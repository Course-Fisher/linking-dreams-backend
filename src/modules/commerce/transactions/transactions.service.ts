import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  inArray,
  notExists,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import PDFDocument from 'pdfkit';

import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  CloudinaryService,
  resolveAssetFormat,
} from '@cloudinary/cloudinary.service';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import { paginate } from '@utils/pagination.util';
import { InstructorContextService } from '@shared/instructor-context.service';
import {
  LedgerExecutor,
  LedgerService,
} from '@modules/commerce/ledger/ledger.service';
import { CreatePaymentProofDto } from './dto/create-payment-proof.dto';
import { ReviewTransactionDto } from './dto/review-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

function allocateProRata(
  total: string | number,
  weights: (string | number | null)[],
): string[] {
  const totalValue = Number(total ?? 0);
  const values = weights.map((weight) => Number(weight ?? 0));
  const weightSum = values.reduce((sum, value) => sum + value, 0);

  const shares = values.map((value) =>
    weightSum > 0
      ? (totalValue * value) / weightSum
      : totalValue / (values.length || 1),
  );

  const rounded = shares.map((share) => Number(share.toFixed(2)));
  const drift = Number(
    (totalValue - rounded.reduce((sum, value) => sum + value, 0)).toFixed(2),
  );
  if (rounded.length > 0) {
    rounded[rounded.length - 1] = Number(
      (rounded[rounded.length - 1] + drift).toFixed(2),
    );
  }

  return rounded.map((value) => value.toFixed(2));
}

interface InvoiceData {
  invoiceNumber: string;
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  originalAmount: string;
  discountAmount: string;
  amount: string;
  status: string;
  issuedAt: Date;
  paidAt: Date | null;
}

type TransactionStatus = 'pending' | 'completed' | 'failed' | 'refunded';
type TransactionPurchaseType = 'full' | 'partial';
type TransactionSortBy = 'createdAt' | 'amount' | 'status';

type ScopedCourseIds = ReturnType<MemberScopeService['courseIdsWhere']>;

interface TransactionsQueryParams {
  scopedCourseIds?: ScopedCourseIds;
  id?: number;
  status?: TransactionStatus;
  studentId?: string;
  courseId?: number;
  categoryId?: number;
  instructorId?: string;
  purchaseType?: TransactionPurchaseType;
  sortBy?: TransactionSortBy;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

const TRANSACTION_SORT_COLUMNS = {
  createdAt: schema.transactions.createdAt,
  amount: schema.transactions.amount,
  status: schema.transactions.status,
} as const;

const PURCHASE_TYPE_SQL = sql<TransactionPurchaseType>`case when exists (
  select 1 from transaction_modules tm
  where tm.transaction_id = ${schema.transactions.id}
) then 'partial' else 'full' end`;

const FULL_TRANSACTION_COLUMNS = {
  id: schema.transactions.id,
  studentId: schema.transactions.studentId,
  courseId: schema.transactions.courseId,
  amount: schema.transactions.amount,
  status: schema.transactions.status,
  remarks: schema.transactions.remarks,
  adminRemarks: schema.transactions.adminRemarks,
  reviewedById: schema.transactions.reviewedById,
  reviewedAt: schema.transactions.reviewedAt,
  paymentProofUrl: schema.transactions.paymentProofUrl,
  contactPhone: schema.transactions.contactPhone,
  billImage: schema.transactions.billImage,
  billImagePublicId: schema.transactions.billImagePublicId,
  systemImage: schema.transactions.systemImage,
  systemImagePublicId: schema.transactions.systemImagePublicId,
  invoiceImage: schema.transactions.invoiceImage,
  invoiceImagePublicId: schema.transactions.invoiceImagePublicId,
  createdAt: schema.transactions.createdAt,
  updatedAt: schema.transactions.updatedAt,
  studentName: schema.user.name,
  studentEmail: schema.user.email,
  courseTitle: schema.courses.title,
  purchaseType: PURCHASE_TYPE_SQL,
} as const;

@Injectable()
export class TransactionsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly instructorContext: InstructorContextService,
    private readonly cloudinary: CloudinaryService,
    private readonly ledger: LedgerService,
  ) {}

  private async nextCrn(
    courseId: number,
    tx: Pick<NodePgDatabase<typeof schema>, 'insert' | 'select' | 'update'>,
  ): Promise<number> {
    const [{ maxCrn }] = await tx
      .select({
        maxCrn: sql<number>`coalesce(max(${schema.enrollments.crn}), 0)`,
      })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.courseId, courseId));

    const nextValue = maxCrn + 1;
    const [row] = await tx
      .insert(schema.crnCounters)
      .values({ courseId, nextCrn: nextValue })
      .onConflictDoUpdate({
        target: schema.crnCounters.courseId,
        set: {
          nextCrn: sql`greatest(${schema.crnCounters.nextCrn} + 1, ${nextValue})`,
        },
      })
      .returning({ nextCrn: schema.crnCounters.nextCrn });
    return row.nextCrn;
  }

  private withSignedImageUrls<
    T extends {
      paymentProofUrl: string | null;
      paymentProofPublicId: string | null;
      billImage: string | null;
      billImagePublicId: string | null;
      systemImage: string | null;
      systemImagePublicId: string | null;
      invoiceImage: string | null;
      invoiceImagePublicId: string | null;
    },
  >(row: T): T {
    return {
      ...row,
      paymentProofUrl: row.paymentProofPublicId
        ? this.signImage(row.paymentProofPublicId, row.paymentProofUrl)
        : row.paymentProofUrl,
      billImage: row.billImagePublicId
        ? this.signImage(row.billImagePublicId, row.billImage)
        : row.billImage,
      systemImage: row.systemImagePublicId
        ? this.signImage(row.systemImagePublicId, row.systemImage)
        : row.systemImage,
      invoiceImage: row.invoiceImagePublicId
        ? this.signImage(row.invoiceImagePublicId, row.invoiceImage)
        : row.invoiceImage,
    };
  }

  private signImage(publicId: string, storedUrl: string | null): string {
    return this.cloudinary.signUrl(publicId, {
      format: resolveAssetFormat({ url: storedUrl }),
    });
  }

  private withStudentSignedImageUrls<
    T extends {
      paymentProofUrl: string | null;
      paymentProofPublicId: string | null;
      billImage: string | null;
      billImagePublicId: string | null;
      invoiceImage: string | null;
      invoiceImagePublicId: string | null;
    },
  >(
    row: T,
  ): Omit<
    T,
    'paymentProofPublicId' | 'billImagePublicId' | 'invoiceImagePublicId'
  > {
    const {
      paymentProofPublicId,
      billImagePublicId,
      invoiceImagePublicId,
      ...rest
    } = row;
    return {
      ...rest,
      paymentProofUrl: paymentProofPublicId
        ? this.signImage(paymentProofPublicId, row.paymentProofUrl)
        : row.paymentProofUrl,
      billImage: billImagePublicId
        ? this.signImage(billImagePublicId, row.billImage)
        : row.billImage,
      invoiceImage: invoiceImagePublicId
        ? this.signImage(invoiceImagePublicId, row.invoiceImage)
        : row.invoiceImage,
    };
  }

  private buildTransactionConditions(params: {
    scopedCourseIds?: ScopedCourseIds;
    id?: number;
    status?: TransactionStatus;
    studentId?: string;
    courseId?: number;
    categoryId?: number;
    instructorId?: string;
    purchaseType?: TransactionPurchaseType;
  }): SQL | undefined {
    const conditions: SQL[] = [];

    if (params.id !== undefined)
      conditions.push(eq(schema.transactions.id, params.id));
    if (params.status)
      conditions.push(eq(schema.transactions.status, params.status));
    if (params.studentId)
      conditions.push(eq(schema.transactions.studentId, params.studentId));
    if (params.scopedCourseIds)
      conditions.push(
        inArray(schema.transactions.courseId, params.scopedCourseIds),
      );
    if (params.courseId)
      conditions.push(eq(schema.transactions.courseId, params.courseId));
    if (params.categoryId !== undefined)
      conditions.push(
        inArray(
          schema.transactions.courseId,
          this.database
            .select({ id: schema.courses.id })
            .from(schema.courses)
            .where(eq(schema.courses.categoryId, params.categoryId)),
        ),
      );
    if (params.instructorId)
      conditions.push(
        inArray(
          schema.transactions.courseId,
          this.database
            .select({ id: schema.courses.id })
            .from(schema.courses)
            .where(eq(schema.courses.teacherId, params.instructorId)),
        ),
      );
    if (params.purchaseType) {
      const moduleRows = this.database
        .select({ id: schema.transactionModules.id })
        .from(schema.transactionModules)
        .where(
          eq(schema.transactionModules.transactionId, schema.transactions.id),
        );
      conditions.push(
        params.purchaseType === 'partial'
          ? exists(moduleRows)
          : notExists(moduleRows),
      );
    }

    return conditions.length > 0 ? and(...conditions) : undefined;
  }

  private resolveTransactionOrderBy(
    sortBy?: TransactionSortBy,
    sortOrder?: 'asc' | 'desc',
  ): SQL {
    const column =
      (sortBy && TRANSACTION_SORT_COLUMNS[sortBy]) ??
      schema.transactions.createdAt;
    return sortOrder === 'asc' ? asc(column) : desc(column);
  }

  async create(
    data: {
      studentId: string;
      courseId: number;
      amount: string;
      remarks?: string;
      status?: TransactionStatus;
      originalAmount?: string;
      discountAmount?: string;
      couponId?: number;
      moduleIds?: number[];
      bundleIds?: number[];
    },
    tx: Pick<NodePgDatabase<typeof schema>, 'insert'> = this.database,
  ) {
    const [transaction] = await tx
      .insert(schema.transactions)
      .values({
        studentId: data.studentId,
        courseId: data.courseId,
        amount: data.amount,
        originalAmount: data.originalAmount ?? data.amount,
        discountAmount: data.discountAmount ?? '0',
        couponId: data.couponId,
        remarks: data.remarks ?? null,
        status: data.status ?? 'pending',
      })
      .returning();

    if (data.moduleIds && data.moduleIds.length > 0) {
      await tx.insert(schema.transactionModules).values(
        data.moduleIds.map((moduleId) => ({
          transactionId: transaction.id,
          moduleId,
        })),
      );
    }

    if (data.bundleIds && data.bundleIds.length > 0) {
      await tx.insert(schema.transactionBundles).values(
        data.bundleIds.map((bundleId) => ({
          transactionId: transaction.id,
          bundleId,
        })),
      );
    }

    return transaction;
  }

  async findAllForAdmin(params: TransactionsQueryParams) {
    const {
      scopedCourseIds,
      id,
      status,
      studentId,
      courseId,
      categoryId,
      instructorId,
      purchaseType,
      sortBy,
      sortOrder,
      page = 1,
      limit = 10,
    } = params;

    const offset = (page - 1) * limit;
    const where = this.buildTransactionConditions({
      scopedCourseIds,
      id,
      status,
      studentId,
      courseId,
      categoryId,
      instructorId,
      purchaseType,
    });

    const rows = await this.database.query.transactions.findMany({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        amount: true,
        status: true,
        remarks: true,
        adminRemarks: true,
        reviewedById: true,
        reviewedAt: true,
        paymentProofUrl: true,
        paymentProofPublicId: true,
        contactPhone: true,
        billImage: true,
        billImagePublicId: true,
        systemImage: true,
        systemImagePublicId: true,
        invoiceImage: true,
        invoiceImagePublicId: true,
        createdAt: true,
        updatedAt: true,
      },
      with: {
        student: { columns: { name: true, email: true } },
        course: { columns: { title: true } },
      },
      extras: { purchaseType: PURCHASE_TYPE_SQL.as('purchase_type') },
      where,
      orderBy: this.resolveTransactionOrderBy(sortBy, sortOrder),
      limit: limit + 1,
      offset,
    });

    return paginate(
      rows.map((row) => this.withSignedImageUrls(row)),
      limit,
      page,
    );
  }

  async findAllForInstructor(
    session: UserSession,
    params: TransactionsQueryParams,
  ) {
    const {
      id,
      status,
      studentId,
      courseId,
      categoryId,
      purchaseType,
      sortBy,
      sortOrder,
      page = 1,
      limit = 10,
    } = params;

    const offset = (page - 1) * limit;
    const where = this.buildTransactionConditions({
      id,
      status,
      studentId,
      courseId,
      categoryId,
      purchaseType,
    });
    const instructorId = this.instructorContext.resolveInstructorId(session);

    const rows = await this.database
      .select(FULL_TRANSACTION_COLUMNS)
      .from(schema.transactions)
      .innerJoin(schema.user, eq(schema.transactions.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.transactions.courseId, schema.courses.id),
      )
      .where(and(where, eq(schema.courses.teacherId, instructorId)))
      .orderBy(this.resolveTransactionOrderBy(sortBy, sortOrder))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findAll(
    session: UserSession,
    params: {
      page?: number;
      limit?: number;
      status?: TransactionsQueryParams['status'];
      courseId?: number;
    },
  ) {
    const { page = 1, limit = 10, status, courseId } = params;

    const offset = (page - 1) * limit;
    const where = this.buildTransactionConditions({
      studentId: session.user.id,
      status,
      courseId,
    });

    const rows = await this.database.query.transactions.findMany({
      columns: {
        id: true,
        courseId: true,
        amount: true,
        status: true,
        remarks: true,
        adminRemarks: true,
        reviewedAt: true,
        paymentProofUrl: true,
        paymentProofPublicId: true,
        contactPhone: true,
        billImage: true,
        billImagePublicId: true,
        invoiceImage: true,
        invoiceImagePublicId: true,
        createdAt: true,
      },
      with: {
        course: { columns: { title: true } },
      },
      where,
      orderBy: desc(schema.transactions.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(
      rows.map((row) => this.withStudentSignedImageUrls(row)),
      limit,
      page,
    );
  }

  async findOne(id: number, session: UserSession) {
    const transaction = await this.database.query.transactions.findFirst({
      columns: {
        id: true,
        courseId: true,
        amount: true,
        status: true,
        remarks: true,
        adminRemarks: true,
        reviewedAt: true,
        paymentProofUrl: true,
        paymentProofPublicId: true,
        contactPhone: true,
        billImage: true,
        billImagePublicId: true,
        invoiceImage: true,
        invoiceImagePublicId: true,
        createdAt: true,
      },
      with: {
        course: { columns: { title: true } },
      },
      where: and(
        eq(schema.transactions.id, id),
        eq(schema.transactions.studentId, session.user.id),
      ),
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    return this.withStudentSignedImageUrls(transaction);
  }

  async getInvoice(id: number, session: UserSession): Promise<InvoiceData> {
    const transaction = await this.database.query.transactions.findFirst({
      columns: {
        id: true,
        studentId: true,
        amount: true,
        originalAmount: true,
        discountAmount: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
      },
      with: {
        course: { columns: { title: true } },
        student: { columns: { name: true, email: true } },
      },
      where: eq(schema.transactions.id, id),
    });

    if (!transaction || transaction.studentId !== session.user.id) {
      throw new NotFoundException('Transaction not found');
    }

    return {
      invoiceNumber: `INV-${transaction.id.toString().padStart(6, '0')}`,
      studentName: transaction.student.name,
      studentEmail: transaction.student.email,
      courseTitle: transaction.course.title,
      originalAmount: transaction.originalAmount ?? transaction.amount,
      discountAmount: transaction.discountAmount,
      amount: transaction.amount,
      status: transaction.status,
      issuedAt: transaction.createdAt,
      paidAt:
        transaction.status === 'completed' ? transaction.reviewedAt : null,
    };
  }

  async getInvoicePdf(id: number, session: UserSession): Promise<Buffer> {
    const invoice = await this.getInvoice(id, session);
    return this.renderInvoicePdf(invoice);
  }

  private renderInvoicePdf(invoice: InvoiceData): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(20).text('Coursefisher');
      doc.fontSize(10).fillColor('#666666').text('Invoice');
      doc.moveDown(1.5);

      doc.fillColor('#000000').fontSize(11);
      doc.text(`Invoice Number: ${invoice.invoiceNumber}`);
      doc.text(`Issued: ${invoice.issuedAt.toLocaleDateString()}`);
      if (invoice.paidAt)
        doc.text(`Paid: ${invoice.paidAt.toLocaleDateString()}`);
      doc.text(`Status: ${invoice.status.toUpperCase()}`);
      doc.moveDown(1);

      doc.text(`Billed to: ${invoice.studentName}`);
      doc.text(invoice.studentEmail);
      doc.moveDown(1);

      doc.fontSize(13).text('Course');
      doc.fontSize(11).text(invoice.courseTitle);
      doc.moveDown(1.5);

      const left = 50;
      const right = 500;
      let y = doc.y;
      doc.text('Original amount', left, y);
      doc.text(`NPR ${invoice.originalAmount}`, right - 100, y, {
        width: 100,
        align: 'right',
      });

      y += 20;
      doc.text('Discount', left, y);
      doc.text(`-NPR ${invoice.discountAmount}`, right - 100, y, {
        width: 100,
        align: 'right',
      });

      y += 25;
      doc.moveTo(left, y).lineTo(right, y).stroke();

      y += 10;
      doc.fontSize(13).text('Total paid', left, y);
      doc.text(`NPR ${invoice.amount}`, right - 100, y, {
        width: 100,
        align: 'right',
      });

      doc.end();
    });
  }

  async findOneForInstructor(id: number, session: UserSession) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    const [transaction] = await this.database
      .select(FULL_TRANSACTION_COLUMNS)
      .from(schema.transactions)
      .innerJoin(schema.user, eq(schema.transactions.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.transactions.courseId, schema.courses.id),
      )
      .where(
        and(
          eq(schema.transactions.id, id),
          eq(schema.courses.teacherId, instructorId),
        ),
      )
      .limit(1);

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    return transaction;
  }

  async findOneForAdmin(id: number) {
    const transaction = await this.database.query.transactions.findFirst({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        amount: true,
        status: true,
        remarks: true,
        adminRemarks: true,
        reviewedById: true,
        reviewedAt: true,
        paymentProofUrl: true,
        paymentProofPublicId: true,
        contactPhone: true,
        billImage: true,
        billImagePublicId: true,
        systemImage: true,
        systemImagePublicId: true,
        invoiceImage: true,
        invoiceImagePublicId: true,
        createdAt: true,
        updatedAt: true,
      },
      with: {
        student: { columns: { name: true, email: true } },
        course: { columns: { title: true, teacherId: true } },
      },
      where: eq(schema.transactions.id, id),
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    return this.withSignedImageUrls(transaction);
  }

  private async grantAccess(
    transaction: {
      id: number;
      studentId: string;
      courseId: number;
      amount: string;
    },
    options: {
      adminRemarks: string | null;
      reviewedById?: string;
      invoiceImage?: string;
      invoiceImagePublicId?: string;
    },
  ) {
    const [updated] = await this.database.transaction(async (tx) => {
      await this.createEnrollment(transaction, tx);

      return tx
        .update(schema.transactions)
        .set({
          status: 'completed',
          adminRemarks: options.adminRemarks,
          reviewedById: options.reviewedById,
          reviewedAt: new Date(),
          ...(options.invoiceImage !== undefined && {
            invoiceImage: options.invoiceImage,
          }),
          ...(options.invoiceImagePublicId !== undefined && {
            invoiceImagePublicId: options.invoiceImagePublicId,
          }),
        })
        .where(eq(schema.transactions.id, transaction.id))
        .returning();
    });

    return updated;
  }

  async completeFromGateway(id: number, data: { providerTxnId?: string }) {
    const transaction = await this.database.query.transactions.findFirst({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        amount: true,
        status: true,
      },
      with: {
        student: { columns: { name: true } },
        course: { columns: { title: true, teacherId: true } },
      },
      where: eq(schema.transactions.id, id),
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    if (transaction.status !== 'pending') {
      return transaction;
    }

    const updated = await this.grantAccess(transaction, {
      adminRemarks: data.providerTxnId
        ? `Gateway ref: ${data.providerTxnId}`
        : null,
    });

    this.eventEmitter.emit('transaction.verified', {
      transactionId: id,
      courseId: transaction.courseId,
      studentId: transaction.studentId,
      studentName: transaction.student.name,
      teacherId: transaction.course.teacherId,
      courseTitle: transaction.course.title,
      status: 'completed',
    });

    return updated;
  }

  async submitPaymentProof(
    id: number,
    session: UserSession,
    dto: CreatePaymentProofDto,
    file?: Express.Multer.File,
  ) {
    const transaction = await this.database.query.transactions.findFirst({
      where: eq(schema.transactions.id, id),
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }
    if (transaction.studentId !== session.user.id) {
      throw new ForbiddenException('This transaction does not belong to you');
    }
    if (transaction.status !== 'pending') {
      throw new ConflictException('This transaction is no longer pending');
    }
    if (!file) {
      throw new BadRequestException('A payment-proof file is required');
    }

    const result = await this.cloudinary.upload(file, 'payment-proofs', {
      type: 'authenticated',
    });

    const [updated] = await this.database
      .update(schema.transactions)
      .set({
        paymentProofUrl: result.secureUrl,
        paymentProofPublicId: result.publicId,
        contactPhone: dto.phoneNumber,
      })
      .where(eq(schema.transactions.id, id))
      .returning({
        id: schema.transactions.id,
        courseId: schema.transactions.courseId,
        amount: schema.transactions.amount,
        status: schema.transactions.status,
        remarks: schema.transactions.remarks,
        adminRemarks: schema.transactions.adminRemarks,
        reviewedAt: schema.transactions.reviewedAt,
        paymentProofUrl: schema.transactions.paymentProofUrl,
        paymentProofPublicId: schema.transactions.paymentProofPublicId,
        contactPhone: schema.transactions.contactPhone,
        billImage: schema.transactions.billImage,
        billImagePublicId: schema.transactions.billImagePublicId,
        invoiceImage: schema.transactions.invoiceImage,
        invoiceImagePublicId: schema.transactions.invoiceImagePublicId,
        createdAt: schema.transactions.createdAt,
      });

    return this.withStudentSignedImageUrls(updated);
  }

  async update(id: number, dto: UpdateTransactionDto, session: UserSession) {
    const transaction = await this.database.query.transactions.findFirst({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        amount: true,
        status: true,
      },
      with: {
        student: { columns: { name: true } },
        course: { columns: { title: true, teacherId: true } },
      },
      where: eq(schema.transactions.id, id),
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    const isReviewTransition =
      transaction.status === 'pending' &&
      dto.status !== undefined &&
      (dto.status === 'completed' || dto.status === 'failed');

    if (isReviewTransition) {
      const isApprove = dto.status === 'completed';

      const updated = isApprove
        ? await this.grantAccess(transaction, {
            adminRemarks: dto.adminRemarks ?? null,
            reviewedById: session.user.id,
            invoiceImage: dto.invoiceImage,
            invoiceImagePublicId: dto.invoiceImagePublicId,
          })
        : (
            await this.database
              .update(schema.transactions)
              .set({
                status: 'failed',
                adminRemarks: dto.adminRemarks ?? null,
                reviewedById: session.user.id,
                reviewedAt: new Date(),
                ...(dto.invoiceImage !== undefined && {
                  invoiceImage: dto.invoiceImage,
                }),
                ...(dto.invoiceImagePublicId !== undefined && {
                  invoiceImagePublicId: dto.invoiceImagePublicId,
                }),
              })
              .where(eq(schema.transactions.id, id))
              .returning()
          )[0];

      this.eventEmitter.emit('transaction.verified', {
        transactionId: id,
        courseId: transaction.courseId,
        studentId: transaction.studentId,
        studentName: transaction.student.name,
        teacherId: transaction.course.teacherId,
        courseTitle: transaction.course.title,
        status: dto.status!,
      });

      return this.withSignedImageUrls(updated);
    }

    const [updated] = await this.database
      .update(schema.transactions)
      .set({
        ...(dto.billImage !== undefined && { billImage: dto.billImage }),
        ...(dto.billImagePublicId !== undefined && {
          billImagePublicId: dto.billImagePublicId,
        }),
        ...(dto.systemImage !== undefined && { systemImage: dto.systemImage }),
        ...(dto.systemImagePublicId !== undefined && {
          systemImagePublicId: dto.systemImagePublicId,
        }),
        ...(dto.invoiceImage !== undefined && {
          invoiceImage: dto.invoiceImage,
        }),
        ...(dto.invoiceImagePublicId !== undefined && {
          invoiceImagePublicId: dto.invoiceImagePublicId,
        }),
        ...(dto.status !== undefined && {
          status: dto.status as TransactionStatus,
        }),
      })
      .where(eq(schema.transactions.id, id))
      .returning();

    if (!updated) {
      throw new NotFoundException('Transaction not found');
    }

    return this.withSignedImageUrls(updated);
  }

  async reviewTransaction(
    id: number,
    session: UserSession,
    dto: ReviewTransactionDto,
  ) {
    const transaction = await this.database.query.transactions.findFirst({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        amount: true,
        status: true,
      },
      with: {
        student: { columns: { name: true } },
        course: { columns: { title: true, teacherId: true } },
      },
      where: eq(schema.transactions.id, id),
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }
    if (transaction.status !== 'pending') {
      throw new ConflictException('This transaction has already been reviewed');
    }

    const status = dto.action === 'approve' ? 'completed' : 'failed';

    const updated =
      dto.action === 'approve'
        ? await this.grantAccess(transaction, {
            adminRemarks: dto.reason ?? null,
            reviewedById: session.user.id,
            invoiceImage: dto.invoiceImage,
            invoiceImagePublicId: dto.invoiceImagePublicId,
          })
        : (
            await this.database
              .update(schema.transactions)
              .set({
                status: 'failed',
                adminRemarks: dto.reason ?? null,
                reviewedById: session.user.id,
                reviewedAt: new Date(),
                ...(dto.invoiceImage !== undefined && {
                  invoiceImage: dto.invoiceImage,
                }),
                ...(dto.invoiceImagePublicId !== undefined && {
                  invoiceImagePublicId: dto.invoiceImagePublicId,
                }),
              })
              .where(eq(schema.transactions.id, id))
              .returning()
          )[0];

    this.eventEmitter.emit('transaction.verified', {
      transactionId: id,
      courseId: transaction.courseId,
      studentId: transaction.studentId,
      studentName: transaction.student.name,
      teacherId: transaction.course.teacherId,
      courseTitle: transaction.course.title,
      status,
    });

    return this.withSignedImageUrls(updated);
  }

  private async createEnrollment(
    transaction: {
      id: number;
      studentId: string;
      courseId: number;
      amount: string;
    },
    tx: LedgerExecutor = this.database,
  ): Promise<void> {
    const [course] = await tx
      .select({
        teacherId: schema.courses.teacherId,
        splitPercentage: schema.courses.splitPercentage,
      })
      .from(schema.courses)
      .where(eq(schema.courses.id, transaction.courseId))
      .limit(1);

    const purchasedModules = await tx
      .select({
        moduleId: schema.transactionModules.moduleId,
        price: schema.courseModules.price,
      })
      .from(schema.transactionModules)
      .innerJoin(
        schema.courseModules,
        eq(schema.transactionModules.moduleId, schema.courseModules.id),
      )
      .where(eq(schema.transactionModules.transactionId, transaction.id));

    if (purchasedModules.length > 0) {
      const allocations = allocateProRata(
        transaction.amount,
        purchasedModules.map((module) => module.price),
      );

      const created = await tx
        .insert(schema.moduleEnrollments)
        .values(
          purchasedModules.map((module, index) => ({
            studentId: transaction.studentId,
            moduleId: module.moduleId,
            courseId: transaction.courseId,
            pricePaid: allocations[index],
          })),
        )
        .onConflictDoNothing({
          target: [
            schema.moduleEnrollments.studentId,
            schema.moduleEnrollments.moduleId,
          ],
        })
        .returning({
          id: schema.moduleEnrollments.id,
          moduleId: schema.moduleEnrollments.moduleId,
        });

      if (course) {
        for (const [index, module] of purchasedModules.entries()) {
          const enrollment = created.find(
            (r) => r.moduleId === module.moduleId,
          );
          if (!enrollment) continue;

          await this.ledger.recordSale(
            {
              instructorId: course.teacherId,
              grossAmount: allocations[index],
              splitPercentage: course.splitPercentage,
              courseId: transaction.courseId,
              moduleId: module.moduleId,
              studentId: transaction.studentId,
              transactionId: transaction.id,
              sourceType: 'module_enrollment',
              sourceId: enrollment.id,
            },
            tx,
          );
        }
      }

      const partialCrn = await this.nextCrn(transaction.courseId, tx);
      await tx
        .insert(schema.enrollments)
        .values({
          studentId: transaction.studentId,
          courseId: transaction.courseId,
          accessType: 'partial',
          pricePaid: '0',
          status: 'active',
          crn: partialCrn,
        })
        .onConflictDoNothing({
          target: [schema.enrollments.studentId, schema.enrollments.courseId],
        });

      await tx
        .update(schema.enrollments)
        .set({ accessType: 'partial', status: 'active' })
        .where(
          and(
            eq(schema.enrollments.studentId, transaction.studentId),
            eq(schema.enrollments.courseId, transaction.courseId),
            eq(schema.enrollments.accessType, 'free'),
          ),
        );
      return;
    }

    const fullCrn = await this.nextCrn(transaction.courseId, tx);
    const [enrollment] = await tx
      .insert(schema.enrollments)
      .values({
        studentId: transaction.studentId,
        courseId: transaction.courseId,
        accessType: 'full',
        pricePaid: transaction.amount,
        status: 'active',
        crn: fullCrn,
      })
      .onConflictDoUpdate({
        target: [schema.enrollments.studentId, schema.enrollments.courseId],
        set: {
          accessType: 'full',
          pricePaid: transaction.amount,
          status: 'active',
        },
      })
      .returning({ id: schema.enrollments.id });

    if (course && enrollment) {
      await this.ledger.recordSale(
        {
          instructorId: course.teacherId,
          grossAmount: transaction.amount,
          splitPercentage: course.splitPercentage,
          courseId: transaction.courseId,
          studentId: transaction.studentId,
          transactionId: transaction.id,
          sourceType: 'transaction',
          sourceId: transaction.id,
        },
        tx,
      );
    }
  }
}
