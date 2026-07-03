import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import PDFDocument from 'pdfkit';

import { EventEmitter2 } from '@nestjs/event-emitter';
import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { paginate } from '../../../common/utils/pagination.util';
import { AuthorizationService } from '../../../common/shared/authorization.service';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';
import { VerifyTransactionDto } from './dto/verify-transaction.dto';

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

interface TransactionsQueryParams {
  status?: TransactionStatus;
  studentId?: string;
  courseId?: number;
  page?: number;
  limit?: number;
}

const FULL_TRANSACTION_COLUMNS = {
  id: schema.transactions.id,
  studentId: schema.transactions.studentId,
  courseId: schema.transactions.courseId,
  amount: schema.transactions.amount,
  status: schema.transactions.status,
  image: schema.transactions.image,
  cloudinaryPublicId: schema.transactions.cloudinaryPublicId,
  remarks: schema.transactions.remarks,
  adminRemarks: schema.transactions.adminRemarks,
  reviewedById: schema.transactions.reviewedById,
  reviewedAt: schema.transactions.reviewedAt,
  createdAt: schema.transactions.createdAt,
  updatedAt: schema.transactions.updatedAt,
  studentName: schema.user.name,
  studentEmail: schema.user.email,
  courseTitle: schema.courses.title,
} as const;

@Injectable()
export class TransactionsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
    private readonly instructorContext: InstructorContextService,
  ) {}

  private nextCrn(courseId: number) {
    return sql<number>`(SELECT COALESCE(MAX(${schema.enrollments.crn}), 0) + 1 FROM ${schema.enrollments} WHERE ${schema.enrollments.courseId} = ${courseId})`;
  }

  private buildTransactionConditions(params: {
    status?: TransactionStatus;
    studentId?: string;
    courseId?: number;
  }): SQL | undefined {
    const conditions: SQL[] = [];

    if (params.status)
      conditions.push(eq(schema.transactions.status, params.status));
    if (params.studentId)
      conditions.push(eq(schema.transactions.studentId, params.studentId));
    if (params.courseId)
      conditions.push(eq(schema.transactions.courseId, params.courseId));

    return conditions.length > 0 ? and(...conditions) : undefined;
  }

  async create(
    data: {
      studentId: string;
      courseId: number;
      amount: string;
      image?: string;
      remarks?: string;
      status?: TransactionStatus;
      originalAmount?: string;
      discountAmount?: string;
      couponId?: number;
      sectionIds?: number[];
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
        image: data.image ?? null,
        remarks: data.remarks ?? null,
        status: data.status ?? 'pending',
      })
      .returning();

    if (data.sectionIds && data.sectionIds.length > 0) {
      await tx.insert(schema.transactionSections).values(
        data.sectionIds.map((sectionId) => ({
          transactionId: transaction.id,
          sectionId,
        })),
      );
    }

    return transaction;
  }

  assertOwnTransaction(
    transaction: { studentId: string },
    session: UserSession,
  ): void {
    if (transaction.studentId !== session.user.id) {
      throw new ForbiddenException(
        'You can only upload receipts for your own transactions',
      );
    }
  }

  async assertCanAccessReceipt(
    transaction: { studentId: string; course: { teacherId: string } },
    session: UserSession,
  ): Promise<void> {
    const isStudent = transaction.studentId === session.user.id;
    const isAdmin = this.authorizationService.isAdmin(session);
    const instructorId = isAdmin
      ? null
      : await this.instructorContext.tryResolveInstructorId(session);
    const isInstructor =
      instructorId !== null && transaction.course.teacherId === instructorId;

    if (!isStudent && !isInstructor && !isAdmin) {
      throw new NotFoundException('Transaction not found');
    }
  }

  async updateReceipt(
    id: number,
    data: { image: string; cloudinaryPublicId: string },
  ) {
    const [updated] = await this.database
      .update(schema.transactions)
      .set({
        image: data.image,
        cloudinaryPublicId: data.cloudinaryPublicId,
      })
      .where(eq(schema.transactions.id, id))
      .returning();

    if (!updated) {
      throw new NotFoundException('Transaction not found');
    }

    return updated;
  }

  async findAllForAdmin(params: TransactionsQueryParams) {
    const { status, studentId, courseId, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;
    const where = this.buildTransactionConditions({
      status,
      studentId,
      courseId,
    });

    const rows = await this.database.query.transactions.findMany({
      columns: {
        id: true,
        studentId: true,
        courseId: true,
        amount: true,
        status: true,
        image: true,
        cloudinaryPublicId: true,
        remarks: true,
        adminRemarks: true,
        reviewedById: true,
        reviewedAt: true,
        createdAt: true,
        updatedAt: true,
      },
      with: {
        student: { columns: { name: true, email: true } },
        course: { columns: { title: true } },
      },
      where,
      orderBy: desc(schema.transactions.createdAt),
      limit: limit + 1,
      offset,
    });

    return paginate(rows, limit, page);
  }

  async findAllForInstructor(
    session: UserSession,
    params: TransactionsQueryParams,
  ) {
    const { status, studentId, courseId, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;
    const where = this.buildTransactionConditions({
      status,
      studentId,
      courseId,
    });
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);

    const rows = await this.database
      .select(FULL_TRANSACTION_COLUMNS)
      .from(schema.transactions)
      .innerJoin(schema.user, eq(schema.transactions.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.transactions.courseId, schema.courses.id),
      )
      .where(and(where, eq(schema.courses.teacherId, instructorId)))
      .orderBy(desc(schema.transactions.createdAt))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findAllForStudent(
    session: UserSession,
    params: { page?: number; limit?: number },
  ) {
    const { page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;
    const where = this.buildTransactionConditions({
      studentId: session.user.id,
    });

    const rows = await this.database.query.transactions.findMany({
      columns: {
        id: true,
        courseId: true,
        amount: true,
        status: true,
        image: true,
        cloudinaryPublicId: true,
        remarks: true,
        adminRemarks: true,
        reviewedAt: true,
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

    return paginate(rows, limit, page);
  }

  async findOneForStudent(id: number, session: UserSession) {
    const transaction = await this.database.query.transactions.findFirst({
      columns: {
        id: true,
        courseId: true,
        amount: true,
        status: true,
        image: true,
        cloudinaryPublicId: true,
        remarks: true,
        adminRemarks: true,
        reviewedAt: true,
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

    return transaction;
  }

  async getInvoiceForStudent(
    id: number,
    session: UserSession,
  ): Promise<InvoiceData> {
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

  async getInvoicePdfForStudent(
    id: number,
    session: UserSession,
  ): Promise<Buffer> {
    const invoice = await this.getInvoiceForStudent(id, session);
    return this.renderInvoicePdf(invoice);
  }

  private renderInvoicePdf(invoice: InvoiceData): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(20).text('Linking Dreams');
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
      doc.text(`$${invoice.originalAmount}`, right - 100, y, {
        width: 100,
        align: 'right',
      });

      y += 20;
      doc.text('Discount', left, y);
      doc.text(`-$${invoice.discountAmount}`, right - 100, y, {
        width: 100,
        align: 'right',
      });

      y += 25;
      doc.moveTo(left, y).lineTo(right, y).stroke();

      y += 10;
      doc.fontSize(13).text('Total paid', left, y);
      doc.text(`$${invoice.amount}`, right - 100, y, {
        width: 100,
        align: 'right',
      });

      doc.end();
    });
  }

  async findOneForInstructor(id: number, session: UserSession) {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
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
        image: true,
        cloudinaryPublicId: true,
        remarks: true,
        adminRemarks: true,
        reviewedById: true,
        reviewedAt: true,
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

    return transaction;
  }

  async verify(id: number, dto: VerifyTransactionDto, session: UserSession) {
    const transaction = await this.findOneForAdmin(id);

    if (transaction.status !== 'pending') {
      throw new BadRequestException('Transaction is not in pending status');
    }

    const isAdmin = this.authorizationService.isAdmin(session);
    const instructorId = isAdmin
      ? null
      : await this.instructorContext.tryResolveInstructorId(session);

    if (!isAdmin && transaction.course.teacherId !== instructorId) {
      throw new ForbiddenException(
        'You can only verify transactions for your own courses',
      );
    }

    const [updated] = await this.database.transaction(async (tx) => {
      if (dto.status === 'completed') {
        await this.createEnrollment(transaction, tx);
      }

      return tx
        .update(schema.transactions)
        .set({
          status: dto.status,
          adminRemarks: dto.adminRemarks ?? null,
          reviewedById: session.user.id,
          reviewedAt: new Date(),
        })
        .where(eq(schema.transactions.id, id))
        .returning();
    });

    this.eventEmitter.emit('transaction.verified', {
      transactionId: id,
      studentId: transaction.studentId,
      studentName: transaction.student.name,
      teacherId: transaction.course.teacherId,
      courseTitle: transaction.course.title,
      status: dto.status,
    });

    return updated;
  }

  private async createEnrollment(
    transaction: {
      id: number;
      studentId: string;
      courseId: number;
      amount: string;
    },
    tx: Pick<
      NodePgDatabase<typeof schema>,
      'insert' | 'select' | 'update'
    > = this.database,
  ): Promise<void> {
    const purchasedSections = await tx
      .select({
        sectionId: schema.transactionSections.sectionId,
        price: schema.sections.price,
      })
      .from(schema.transactionSections)
      .innerJoin(
        schema.sections,
        eq(schema.transactionSections.sectionId, schema.sections.id),
      )
      .where(eq(schema.transactionSections.transactionId, transaction.id));

    if (purchasedSections.length > 0) {
      await tx.insert(schema.sectionEnrollments).values(
        purchasedSections.map((section) => ({
          studentId: transaction.studentId,
          sectionId: section.sectionId,
          courseId: transaction.courseId,
          pricePaid: section.price,
        })),
      );

      await tx
        .insert(schema.enrollments)
        .values({
          studentId: transaction.studentId,
          courseId: transaction.courseId,
          accessType: 'partial',
          pricePaid: '0',
          status: 'active',
          crn: this.nextCrn(transaction.courseId),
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

    await tx
      .insert(schema.enrollments)
      .values({
        studentId: transaction.studentId,
        courseId: transaction.courseId,
        accessType: 'full',
        pricePaid: transaction.amount,
        status: 'active',
        crn: this.nextCrn(transaction.courseId),
      })
      .onConflictDoUpdate({
        target: [schema.enrollments.studentId, schema.enrollments.courseId],
        set: {
          accessType: 'full',
          pricePaid: transaction.amount,
          status: 'active',
        },
      });
  }
}
