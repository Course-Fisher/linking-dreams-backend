import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import PDFDocument from 'pdfkit';
import { InvoiceEmailService } from '@email/invoice-emails';

import { EventEmitter2 } from '@nestjs/event-emitter';
import { StorageService } from '@storage/storage.service';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { MemberScopeService } from '@shared/member-scope.service';
import { paginate } from '@utils/pagination.util';
import { InstructorContextService } from '@shared/instructor-context.service';
import {
  LedgerExecutor,
  LedgerService,
  share,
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
  from?: string;
  to?: string;
  sortBy?: TransactionSortBy;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export type PaymentState =
  'awaiting_proof' | 'in_review' | 'approved' | 'rejected' | 'refunded';

export function derivePaymentState(
  status: string,
  paymentProofUrl: string | null,
): PaymentState {
  if (status === 'completed') return 'approved';
  if (status === 'failed') return 'rejected';
  if (status === 'refunded') return 'refunded';
  if (status === 'pending' && paymentProofUrl) return 'in_review';
  return 'awaiting_proof';
}

const TRANSACTION_SORT_COLUMNS = {
  createdAt: schema.transactions.createdAt,
  amount: schema.transactions.amount,
  status: schema.transactions.status,
} as const;

const PARTIAL_PURCHASE_SQL = sql`(exists (
  select 1 from transaction_modules tm
  where tm.transaction_id = ${schema.transactions.id}
) and exists (
  select 1 from course_modules cm
  where cm.course_id = ${schema.transactions.courseId}
    and cm.is_published = true
    and cm.type = 'regular'
    and not exists (
      select 1 from transaction_modules tm2
      where tm2.transaction_id = ${schema.transactions.id}
        and tm2.module_id = cm.id
    )
))`;

const PURCHASE_TYPE_SQL = sql<TransactionPurchaseType>`case when ${PARTIAL_PURCHASE_SQL} then 'partial' else 'full' end`;

const COUPON_CODE_SQL = sql<
  string | null
>`(select c.code from coupons c where c.id = ${schema.transactions.couponId})`;

const DISCOUNT_PERCENT_SQL = sql<string>`case when coalesce(${schema.transactions.originalAmount}, 0) > 0 and ${schema.transactions.discountAmount} > 0 then round(least(100, ${schema.transactions.discountAmount} / ${schema.transactions.originalAmount} * 100), 2)::text else '0.00' end`;

const FULL_TRANSACTION_COLUMNS = {
  id: schema.transactions.id,
  studentId: schema.transactions.studentId,
  courseId: schema.transactions.courseId,
  amount: schema.transactions.amount,
  originalAmount: schema.transactions.originalAmount,
  discountAmount: schema.transactions.discountAmount,
  discountPercent: DISCOUNT_PERCENT_SQL,
  couponCode: COUPON_CODE_SQL,
  status: schema.transactions.status,
  remarks: schema.transactions.remarks,
  adminRemarks: schema.transactions.adminRemarks,
  reviewedById: schema.transactions.reviewedById,
  reviewedAt: schema.transactions.reviewedAt,
  paymentProofUrl: schema.transactions.paymentProofUrl,
  contactPhone: schema.transactions.contactPhone,
  billImage: schema.transactions.billImage,
  systemImage: schema.transactions.systemImage,
  invoiceImage: schema.transactions.invoiceImage,
  createdAt: schema.transactions.createdAt,
  updatedAt: schema.transactions.updatedAt,
  studentName: schema.user.name,
  studentEmail: schema.user.email,
  courseTitle: schema.courses.title,
  purchaseType: PURCHASE_TYPE_SQL,
} as const;

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly instructorContext: InstructorContextService,
    private readonly storage: StorageService,
    private readonly ledger: LedgerService,
    private readonly invoiceEmails: InvoiceEmailService,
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

  private async latestRefundStates(
    transactionIds: number[],
  ): Promise<Map<number, string>> {
    const result = new Map<number, string>();
    if (transactionIds.length === 0) return result;
    const rows = await this.database
      .select({
        transactionId: schema.refundRequests.transactionId,
        status: schema.refundRequests.status,
      })
      .from(schema.refundRequests)
      .where(inArray(schema.refundRequests.transactionId, transactionIds))
      .orderBy(asc(schema.refundRequests.createdAt));
    for (const row of rows) result.set(row.transactionId, row.status);
    return result;
  }

  private async withSignedImageUrls<
    T extends {
      paymentProofUrl: string | null;
      billImage: string | null;
      systemImage: string | null;
      invoiceImage: string | null;
    },
  >(row: T): Promise<T> {
    const [paymentProofUrl, billImage, systemImage, invoiceImage] =
      await Promise.all([
        this.storage.signUrl(row.paymentProofUrl),
        this.storage.signUrl(row.billImage),
        this.storage.signUrl(row.systemImage),
        this.storage.signUrl(row.invoiceImage),
      ]);
    return { ...row, paymentProofUrl, billImage, systemImage, invoiceImage };
  }

  private async withStudentSignedImageUrls<
    T extends {
      status: string;
      amount: string;
      paymentProofUrl: string | null;
      billImage: string | null;
      invoiceImage: string | null;
    },
  >(
    row: T,
  ): Promise<T & { paymentState: PaymentState; invoiceAvailable: boolean }> {
    const paymentState = derivePaymentState(row.status, row.paymentProofUrl);
    const [paymentProofUrl, billImage, invoiceImage] = await Promise.all([
      this.storage.signUrl(row.paymentProofUrl),
      this.storage.signUrl(row.billImage),
      this.storage.signUrl(row.invoiceImage),
    ]);
    return {
      ...row,
      paymentProofUrl,
      billImage,
      invoiceImage,
      paymentState,
      invoiceAvailable: row.status === 'completed' && Number(row.amount) > 0,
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
    from?: string;
    to?: string;
  }): SQL | undefined {
    const conditions: SQL[] = [];

    if (params.id !== undefined)
      conditions.push(eq(schema.transactions.id, params.id));
    if (params.status)
      conditions.push(eq(schema.transactions.status, params.status));
    if (params.studentId)
      conditions.push(eq(schema.transactions.studentId, params.studentId));
    else {
      conditions.push(
        sql`(${schema.transactions.amount}::numeric > 0 OR ${schema.transactions.couponId} IS NOT NULL)`,
      );
      conditions.push(
        sql`NOT (${schema.transactions.status} IN ('pending', 'failed') AND ${schema.transactions.paymentProofUrl} IS NULL AND ${schema.transactions.reviewedAt} IS NULL)`,
      );
    }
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
    if (params.from) {
      const fromDate = new Date(params.from);
      if (!Number.isNaN(fromDate.getTime()))
        conditions.push(sql`${schema.transactions.createdAt} >= ${fromDate}`);
    }
    if (params.to) {
      const toDate = new Date(params.to);
      if (!Number.isNaN(toDate.getTime())) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(params.to))
          toDate.setUTCHours(23, 59, 59, 999);
        conditions.push(sql`${schema.transactions.createdAt} <= ${toDate}`);
      }
    }
    if (params.purchaseType) {
      conditions.push(
        params.purchaseType === 'partial'
          ? PARTIAL_PURCHASE_SQL
          : sql`not ${PARTIAL_PURCHASE_SQL}`,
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
      from,
      to,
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
      from,
      to,
    });

    const rows = await this.database.query.transactions.findMany({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        amount: true,
        originalAmount: true,
        discountAmount: true,
        status: true,
        remarks: true,
        adminRemarks: true,
        reviewedById: true,
        reviewedAt: true,
        paymentProofUrl: true,
        contactPhone: true,
        billImage: true,
        systemImage: true,
        invoiceImage: true,
        createdAt: true,
        updatedAt: true,
      },
      with: {
        student: { columns: { name: true, email: true } },
        course: { columns: { title: true } },
      },
      extras: {
        purchaseType: PURCHASE_TYPE_SQL.as('purchase_type'),
        discountPercent: DISCOUNT_PERCENT_SQL.as('discount_percent'),
        couponCode: COUPON_CODE_SQL.as('coupon_code'),
      },
      where,
      orderBy: this.resolveTransactionOrderBy(sortBy, sortOrder),
      limit: limit + 1,
      offset,
    });

    return paginate(
      await Promise.all(rows.map((row) => this.withSignedImageUrls(row))),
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
      from,
      to,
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
      from,
      to,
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
        contactPhone: true,
        billImage: true,
        invoiceImage: true,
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

    const refundStates = await this.latestRefundStates(rows.map((r) => r.id));

    return paginate(
      await Promise.all(
        rows.map(async (row) => {
          const refundStatus = refundStates.get(row.id) ?? null;
          return {
            ...(await this.withStudentSignedImageUrls(row)),
            refundStatus,
            canRequestRefund:
              row.status === 'completed' &&
              Number(row.amount) > 0 &&
              refundStatus !== 'pending' &&
              refundStatus !== 'approved',
          };
        }),
      ),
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
        contactPhone: true,
        billImage: true,
        invoiceImage: true,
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
    if (transaction.status !== 'completed') {
      throw new BadRequestException(
        'An invoice is available once the payment is approved',
      );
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

  private async emailInvoice(transactionId: number): Promise<void> {
    try {
      const transaction = await this.database.query.transactions.findFirst({
        columns: {
          id: true,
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
        where: eq(schema.transactions.id, transactionId),
      });
      if (
        !transaction ||
        transaction.status !== 'completed' ||
        Number(transaction.amount) <= 0
      ) {
        return;
      }

      const invoice: InvoiceData = {
        invoiceNumber: `INV-${transaction.id.toString().padStart(6, '0')}`,
        studentName: transaction.student.name,
        studentEmail: transaction.student.email,
        courseTitle: transaction.course.title,
        originalAmount: transaction.originalAmount ?? transaction.amount,
        discountAmount: transaction.discountAmount,
        amount: transaction.amount,
        status: transaction.status,
        issuedAt: transaction.createdAt,
        paidAt: transaction.reviewedAt,
      };
      const pdf = await this.renderInvoicePdf(invoice);
      await this.invoiceEmails.sendInvoice(
        invoice.studentEmail,
        {
          studentName: invoice.studentName,
          courseTitle: invoice.courseTitle,
          invoiceNumber: invoice.invoiceNumber,
          amount: invoice.amount,
        },
        pdf,
      );
    } catch (error) {
      this.logger.error(`Failed to email invoice for ${transactionId}`, error);
    }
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
        originalAmount: true,
        discountAmount: true,
        status: true,
        remarks: true,
        adminRemarks: true,
        reviewedById: true,
        reviewedAt: true,
        paymentProofUrl: true,
        contactPhone: true,
        billImage: true,
        systemImage: true,
        invoiceImage: true,
        createdAt: true,
        updatedAt: true,
      },
      with: {
        student: { columns: { name: true, email: true } },
        course: { columns: { title: true, teacherId: true } },
      },
      extras: {
        discountPercent: DISCOUNT_PERCENT_SQL.as('discount_percent'),
        couponCode: COUPON_CODE_SQL.as('coupon_code'),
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
        })
        .where(eq(schema.transactions.id, transaction.id))
        .returning();
    });

    void this.emailInvoice(transaction.id);

    return updated;
  }

  async completeFromGateway(
    id: number,
    data: { providerTxnId?: string },
    options: { silent?: boolean } = {},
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
      return transaction;
    }

    const updated = await this.grantAccess(transaction, {
      adminRemarks: data.providerTxnId
        ? `Gateway ref: ${data.providerTxnId}`
        : null,
    });

    if (!options.silent) {
      this.eventEmitter.emit('transaction.verified', {
        transactionId: id,
        courseId: transaction.courseId,
        studentId: transaction.studentId,
        studentName: transaction.student.name,
        teacherId: transaction.course.teacherId,
        courseTitle: transaction.course.title,
        status: 'completed',
      });
    }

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
      with: { course: { columns: { title: true } } },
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

    const result = await this.storage.upload(file, 'private', 'payment-proofs');

    const [updated] = await this.database
      .update(schema.transactions)
      .set({
        paymentProofUrl: result.url,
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
        contactPhone: schema.transactions.contactPhone,
        billImage: schema.transactions.billImage,
        invoiceImage: schema.transactions.invoiceImage,
        createdAt: schema.transactions.createdAt,
      });

    this.eventEmitter.emit('transaction.proof_submitted', {
      transactionId: id,
      studentName: session.user.name,
      courseTitle: transaction.course.title,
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
        reviewedAt: true,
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

    if (
      transaction.status === 'refunded' &&
      dto.status !== undefined &&
      dto.status !== 'refunded'
    ) {
      throw new BadRequestException(
        'A refunded transaction cannot be changed to another status',
      );
    }

    const isReviewTransition =
      (transaction.status === 'pending' ||
        (transaction.status === 'failed' &&
          dto.status === 'completed' &&
          transaction.reviewedAt !== null)) &&
      dto.status !== undefined &&
      (dto.status === 'completed' || dto.status === 'failed');

    if (isReviewTransition) {
      const isApprove = dto.status === 'completed';

      const updated = isApprove
        ? await this.grantAccess(transaction, {
            adminRemarks: dto.adminRemarks ?? null,
            reviewedById: session.user.id,
            invoiceImage: dto.invoiceImage,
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
        reason: dto.adminRemarks ?? null,
      });

      return this.withSignedImageUrls(updated);
    }

    if (dto.status === 'completed' && transaction.status !== 'completed') {
      throw new ConflictException(
        'Approve this payment from the review action so access is granted',
      );
    }

    const changes = {
      ...(dto.billImage !== undefined && { billImage: dto.billImage }),
      ...(dto.systemImage !== undefined && { systemImage: dto.systemImage }),
      ...(dto.invoiceImage !== undefined && {
        invoiceImage: dto.invoiceImage,
      }),
      ...(dto.adminRemarks !== undefined && {
        adminRemarks: dto.adminRemarks || null,
      }),
      ...(dto.status !== undefined &&
        dto.status !== transaction.status && {
          status: dto.status as TransactionStatus,
        }),
    };

    if (Object.keys(changes).length === 0) {
      const [current] = await this.database
        .select()
        .from(schema.transactions)
        .where(eq(schema.transactions.id, id))
        .limit(1);
      return this.withSignedImageUrls(current);
    }

    const [updated] = await this.database
      .update(schema.transactions)
      .set(changes)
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
        reviewedAt: true,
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
    const isReapproval =
      transaction.status === 'failed' &&
      dto.action === 'approve' &&
      transaction.reviewedAt !== null;
    if (transaction.status !== 'pending' && !isReapproval) {
      throw new ConflictException('This transaction has already been reviewed');
    }

    const status = dto.action === 'approve' ? 'completed' : 'failed';

    const updated =
      dto.action === 'approve'
        ? await this.grantAccess(transaction, {
            adminRemarks: dto.reason ?? null,
            reviewedById: session.user.id,
            invoiceImage: dto.invoiceImage,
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
      reason: dto.reason ?? null,
    });

    return this.withSignedImageUrls(updated);
  }

  private async grantTrialModules(
    studentId: string,
    courseId: number,
    tx: LedgerExecutor,
  ): Promise<void> {
    const trialModules = await tx
      .select({ id: schema.courseModules.id })
      .from(schema.courseModules)
      .innerJoin(
        schema.moduleBundles,
        eq(schema.courseModules.bundleId, schema.moduleBundles.id),
      )
      .where(
        and(
          eq(schema.courseModules.courseId, courseId),
          eq(schema.courseModules.isPublished, true),
          eq(schema.courseModules.type, 'regular'),
          sql`${schema.moduleBundles.price}::numeric = 0`,
        ),
      );
    if (trialModules.length === 0) return;

    await tx
      .insert(schema.moduleEnrollments)
      .values(
        trialModules.map((module) => ({
          studentId,
          moduleId: module.id,
          courseId,
          pricePaid: '0',
        })),
      )
      .onConflictDoNothing({
        target: [
          schema.moduleEnrollments.studentId,
          schema.moduleEnrollments.moduleId,
        ],
      });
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

    const publishedModules =
      purchasedModules.length > 0
        ? await tx
            .select({ id: schema.courseModules.id })
            .from(schema.courseModules)
            .where(
              and(
                eq(schema.courseModules.courseId, transaction.courseId),
                eq(schema.courseModules.isPublished, true),
                eq(schema.courseModules.type, 'regular'),
              ),
            )
        : [];
    const purchasedIds = new Set(purchasedModules.map((m) => m.moduleId));
    const coversEveryModule =
      publishedModules.length > 0 &&
      publishedModules.every((m) => purchasedIds.has(m.id));

    if (purchasedModules.length > 0 && !coversEveryModule) {
      const allocations = allocateProRata(
        transaction.amount,
        purchasedModules.map((module) => module.price),
      );
      const shareAllocations = allocateProRata(
        share(transaction.amount, course?.splitPercentage ?? 0),
        allocations,
      );

      const prior = await tx
        .select({
          moduleId: schema.moduleEnrollments.moduleId,
          status: schema.moduleEnrollments.status,
        })
        .from(schema.moduleEnrollments)
        .where(
          and(
            eq(schema.moduleEnrollments.studentId, transaction.studentId),
            inArray(
              schema.moduleEnrollments.moduleId,
              purchasedModules.map((module) => module.moduleId),
            ),
          ),
        );
      const reactivated = new Set(
        prior
          .filter((row) => !['active', 'completed'].includes(row.status))
          .map((row) => row.moduleId),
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
        .onConflictDoUpdate({
          target: [
            schema.moduleEnrollments.studentId,
            schema.moduleEnrollments.moduleId,
          ],
          set: {
            status: 'active',
            pricePaid: sql`excluded.price_paid`,
            enrolledAt: new Date(),
            completedAt: null,
          },
          setWhere: sql`${schema.moduleEnrollments.status} NOT IN ('active', 'completed')`,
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
              shareAmount: shareAllocations[index],
              courseId: transaction.courseId,
              moduleId: module.moduleId,
              studentId: transaction.studentId,
              transactionId: transaction.id,
              sourceType: 'module_enrollment',
              sourceId: reactivated.has(module.moduleId)
                ? `${enrollment.id}:${transaction.id}`
                : enrollment.id,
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
            or(
              eq(schema.enrollments.accessType, 'free'),
              inArray(schema.enrollments.status, ['refunded', 'cancelled']),
            ),
          ),
        );

      if (Number(transaction.amount) > 0) {
        await this.grantTrialModules(
          transaction.studentId,
          transaction.courseId,
          tx,
        );
      }

      const owned = await tx
        .select({ moduleId: schema.moduleEnrollments.moduleId })
        .from(schema.moduleEnrollments)
        .where(
          and(
            eq(schema.moduleEnrollments.studentId, transaction.studentId),
            eq(schema.moduleEnrollments.courseId, transaction.courseId),
            inArray(schema.moduleEnrollments.status, ['active', 'completed']),
          ),
        );
      const ownedIds = new Set(owned.map((row) => row.moduleId));
      if (
        publishedModules.length > 0 &&
        publishedModules.every((m) => ownedIds.has(m.id))
      ) {
        await tx
          .update(schema.enrollments)
          .set({ accessType: 'full' })
          .where(
            and(
              eq(schema.enrollments.studentId, transaction.studentId),
              eq(schema.enrollments.courseId, transaction.courseId),
              eq(schema.enrollments.accessType, 'partial'),
            ),
          );
      }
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
