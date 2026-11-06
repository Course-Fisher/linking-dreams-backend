import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { parseRangeEnd, parseRangeStart } from '@utils/date-range.util';
import { paginate } from '@utils/pagination.util';
import { StorageService } from '@storage/storage.service';
import { RefundEmailService } from '@email/refund-emails';
import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { LedgerService } from '@modules/commerce/ledger/ledger.service';
import { CreateRefundRequestDto } from './dto/create-refund-request.dto';
import { ReviewRefundDto } from './dto/review-refund.dto';
import { RefundsQueryDto } from './dto/refunds-query.dto';
import { MemberScopeService } from '@shared/member-scope.service';

type ScopedTransactionIds = ReturnType<
  MemberScopeService['transactionIdsWhere']
>;

interface AdminRefundsQueryParams extends RefundsQueryDto {
  scopedTransactionIds?: ScopedTransactionIds;
}

@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
    private readonly eventEmitter: EventEmitter2,
    private readonly ledger: LedgerService,
    private readonly storage: StorageService,
    private readonly refundEmail: RefundEmailService,
  ) {}

  async createRequest(dto: CreateRefundRequestDto, session: UserSession) {
    const transaction = await this.database.query.transactions.findFirst({
      where: eq(schema.transactions.id, dto.transactionId),
      with: { course: { columns: { title: true, teacherId: true } } },
    });

    if (!transaction || transaction.studentId !== session.user.id) {
      throw new NotFoundException('Transaction not found');
    }

    if (transaction.status !== 'completed') {
      throw new BadRequestException(
        'Only a completed transaction can be refunded',
      );
    }

    const existingPending = await this.database.query.refundRequests.findFirst({
      where: and(
        eq(schema.refundRequests.transactionId, dto.transactionId),
        eq(schema.refundRequests.status, 'pending'),
      ),
    });

    if (existingPending) {
      throw new BadRequestException(
        'A refund request for this transaction is already pending',
      );
    }

    const [refundRequest] = await this.database
      .insert(schema.refundRequests)
      .values({
        transactionId: dto.transactionId,
        studentId: session.user.id,
        reason: dto.reason,
      })
      .returning();

    this.eventEmitter.emit('refund.requested', {
      refundRequestId: refundRequest.id,
      studentName: session.user.name,
      teacherId: transaction.course.teacherId,
      courseTitle: transaction.course.title,
    });

    void this.refundEmail
      .sendRequested(session.user.email, {
        studentName: session.user.name,
        courseTitle: transaction.course.title,
        amount: transaction.amount,
      })
      .catch((error) =>
        this.logger.error(
          `Failed to email refund request ${refundRequest.id}`,
          error,
        ),
      );

    return this.findOneForStudent(refundRequest.id, session);
  }

  async findAllForStudent(session: UserSession, params: RefundsQueryDto) {
    const { id, status, page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.refundRequests.findMany({
      where: and(
        eq(schema.refundRequests.studentId, session.user.id),
        id !== undefined ? eq(schema.refundRequests.id, id) : undefined,
        status ? eq(schema.refundRequests.status, status) : undefined,
      ),
      columns: {
        id: true,
        transactionId: true,
        reason: true,
        status: true,
        adminRemarks: true,
        proofImage: true,
        reviewedAt: true,
        createdAt: true,
      },
      with: {
        transaction: {
          columns: { id: true, amount: true, courseId: true },
          with: { course: { columns: { title: true, thumbnail: true } } },
        },
      },
      orderBy: desc(schema.refundRequests.createdAt),
      limit: limit + 1,
      offset,
    });

    const signed = await Promise.all(
      rows.map(async (row) => ({
        ...row,
        proofImage: await this.storage.signUrl(row.proofImage),
      })),
    );

    return paginate(signed, limit, page);
  }

  async findOneForStudent(id: number, session: UserSession) {
    const refundRequest = await this.database.query.refundRequests.findFirst({
      where: and(
        eq(schema.refundRequests.id, id),
        eq(schema.refundRequests.studentId, session.user.id),
      ),
      columns: {
        id: true,
        transactionId: true,
        reason: true,
        status: true,
        adminRemarks: true,
        proofImage: true,
        reviewedAt: true,
        createdAt: true,
      },
      with: {
        transaction: {
          columns: { id: true, amount: true, courseId: true },
          with: { course: { columns: { title: true, thumbnail: true } } },
        },
      },
    });

    if (!refundRequest) {
      throw new NotFoundException('Refund request not found');
    }

    return this.withSignedProof(refundRequest);
  }

  async findAllForAdmin(params: AdminRefundsQueryParams) {
    const { id, status, page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;

    const conditions = [
      id !== undefined ? eq(schema.refundRequests.id, id) : undefined,
      status ? eq(schema.refundRequests.status, status) : undefined,
      ...this.createdRange(params),
      params.scopedTransactionIds
        ? inArray(
            schema.refundRequests.transactionId,
            params.scopedTransactionIds,
          )
        : undefined,
    ].filter((c) => c !== undefined);
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.database.query.refundRequests.findMany({
      where,
      with: {
        student: { columns: { id: true, name: true, email: true } },
        transaction: {
          columns: { id: true, amount: true, courseId: true },
          with: { course: { columns: { title: true } } },
        },
      },
      orderBy: desc(schema.refundRequests.createdAt),
      limit: limit + 1,
      offset,
    });

    const signed = await Promise.all(
      rows.map((row) => this.withSignedProof(row)),
    );

    return paginate(signed, limit, page);
  }

  async findAllForInstructor(session: UserSession, params: RefundsQueryDto) {
    const { id, status, page = 1, limit = 10 } = params;
    const offset = (page - 1) * limit;
    const instructorId = this.instructorContext.resolveInstructorId(session);

    const rows = await this.database
      .select({
        id: schema.refundRequests.id,
        transactionId: schema.refundRequests.transactionId,
        studentId: schema.refundRequests.studentId,
        reason: schema.refundRequests.reason,
        status: schema.refundRequests.status,
        adminRemarks: schema.refundRequests.adminRemarks,
        proofImage: schema.refundRequests.proofImage,
        reviewedAt: schema.refundRequests.reviewedAt,
        createdAt: schema.refundRequests.createdAt,
        student: {
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
        },
        transaction: {
          id: schema.transactions.id,
          amount: schema.transactions.amount,
          courseId: schema.transactions.courseId,
          courseTitle: schema.courses.title,
        },
      })
      .from(schema.refundRequests)
      .innerJoin(
        schema.transactions,
        eq(schema.refundRequests.transactionId, schema.transactions.id),
      )
      .innerJoin(
        schema.courses,
        eq(schema.transactions.courseId, schema.courses.id),
      )
      .innerJoin(
        schema.user,
        eq(schema.refundRequests.studentId, schema.user.id),
      )
      .where(
        and(
          eq(schema.courses.teacherId, instructorId),
          id !== undefined ? eq(schema.refundRequests.id, id) : undefined,
          status ? eq(schema.refundRequests.status, status) : undefined,
          ...this.createdRange(params),
        ),
      )
      .orderBy(desc(schema.refundRequests.createdAt))
      .limit(limit + 1)
      .offset(offset);

    const signed = await Promise.all(
      rows.map(async (row) => ({
        ...row,
        proofImage: await this.storage.signUrl(row.proofImage),
      })),
    );

    return paginate(signed, limit, page);
  }

  private createdRange(params: { from?: string; to?: string }) {
    const from = parseRangeStart(params.from);
    const to = parseRangeEnd(params.to);
    return [
      from ? gte(schema.refundRequests.createdAt, from) : undefined,
      to ? lte(schema.refundRequests.createdAt, to) : undefined,
    ];
  }

  async attachProof(id: number, proofImage: string, session: UserSession) {
    const refundRequest = this.authorizationService.isAdmin(session)
      ? await this.findOneWithOwnership(id)
      : await this.findOneForInstructor(id, session);

    if (refundRequest.status !== 'approved') {
      throw new BadRequestException(
        'Proof can be attached only to an approved refund',
      );
    }

    const [updated] = await this.database
      .update(schema.refundRequests)
      .set({ proofImage })
      .where(eq(schema.refundRequests.id, id))
      .returning();

    return this.withSignedProof(updated);
  }

  private async withSignedProof<T extends { proofImage: string | null }>(
    row: T,
  ): Promise<T> {
    return { ...row, proofImage: await this.storage.signUrl(row.proofImage) };
  }

  private async findOneWithOwnership(id: number) {
    const refundRequest = await this.database.query.refundRequests.findFirst({
      where: eq(schema.refundRequests.id, id),
      with: {
        student: { columns: { name: true } },
        transaction: {
          columns: { id: true, studentId: true, courseId: true, amount: true },
          with: { course: { columns: { title: true, teacherId: true } } },
        },
      },
    });

    if (!refundRequest) {
      throw new NotFoundException('Refund request not found');
    }

    return refundRequest;
  }

  async findOneForAdmin(id: number) {
    return this.withSignedProof(await this.findOneWithOwnership(id));
  }

  async findOneForInstructor(id: number, session: UserSession) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    const refundRequest = await this.findOneWithOwnership(id);

    if (refundRequest.transaction.course.teacherId !== instructorId) {
      throw new NotFoundException('Refund request not found');
    }

    return this.withSignedProof(refundRequest);
  }

  async review(id: number, dto: ReviewRefundDto, session: UserSession) {
    const refundRequest = await this.findOneWithOwnership(id);

    if (refundRequest.status !== 'pending') {
      throw new BadRequestException('Refund request is not pending');
    }

    const isAdmin = this.authorizationService.isAdmin(session);
    const instructorId = isAdmin
      ? null
      : this.instructorContext.tryResolveInstructorId(session);

    if (
      !isAdmin &&
      refundRequest.transaction.course.teacherId !== instructorId
    ) {
      throw new ForbiddenException(
        'You can only review refunds for your own courses',
      );
    }

    const reviewedAt = new Date();

    const [updated] = await this.database.transaction(async (tx) => {
      if (dto.status === 'approved') {
        await this.revokeAccess(tx, refundRequest.transaction);

        await this.ledger.recordRefund(
          {
            instructorId: refundRequest.transaction.course.teacherId,
            grossAmount: refundRequest.transaction.amount,
            courseId: refundRequest.transaction.courseId,
            studentId: refundRequest.transaction.studentId,
            transactionId: refundRequest.transaction.id,
            sourceId: id,
            occurredAt: reviewedAt,
            note: dto.adminRemarks ?? undefined,
          },
          tx,
        );
      }

      return tx
        .update(schema.refundRequests)
        .set({
          status: dto.status,
          adminRemarks: dto.adminRemarks ?? null,
          ...(dto.proofImage !== undefined && { proofImage: dto.proofImage }),
          reviewedById: session.user.id,
          reviewedAt,
        })
        .where(eq(schema.refundRequests.id, id))
        .returning();
    });

    this.eventEmitter.emit('refund.reviewed', {
      refundRequestId: id,
      studentId: refundRequest.transaction.studentId,
      studentName: refundRequest.student.name,
      teacherId: refundRequest.transaction.course.teacherId,
      courseTitle: refundRequest.transaction.course.title,
      status: dto.status,
    });

    void this.emailDecision(refundRequest, dto).catch((error) =>
      this.logger.error(`Failed to email refund decision ${id}`, error),
    );

    return updated;
  }

  private async emailDecision(
    refundRequest: {
      student: { name: string };
      transaction: {
        studentId: string;
        amount: string;
        course: { title: string };
      };
    },
    dto: ReviewRefundDto,
  ) {
    const [student] = await this.database
      .select({ email: schema.user.email })
      .from(schema.user)
      .where(eq(schema.user.id, refundRequest.transaction.studentId))
      .limit(1);
    if (!student?.email) return;

    await this.refundEmail.sendDecision(student.email, {
      studentName: refundRequest.student.name,
      courseTitle: refundRequest.transaction.course.title,
      amount: refundRequest.transaction.amount,
      status: dto.status,
      remarks: dto.adminRemarks,
    });
  }

  private async revokeAccess(
    tx: Pick<NodePgDatabase<typeof schema>, 'select' | 'update'>,
    transaction: { id: number; studentId: string; courseId: number },
  ) {
    await tx
      .update(schema.transactions)
      .set({ status: 'refunded' })
      .where(eq(schema.transactions.id, transaction.id));

    const purchasedModules = await tx
      .select({ moduleId: schema.transactionModules.moduleId })
      .from(schema.transactionModules)
      .where(eq(schema.transactionModules.transactionId, transaction.id));

    if (purchasedModules.length > 0) {
      const revoked = await tx
        .update(schema.moduleEnrollments)
        .set({ status: 'refunded' })
        .where(
          and(
            eq(schema.moduleEnrollments.studentId, transaction.studentId),
            inArray(
              schema.moduleEnrollments.moduleId,
              purchasedModules.map((m) => m.moduleId),
            ),
          ),
        )
        .returning({ id: schema.moduleEnrollments.id });
      if (revoked.length > 0) {
        const [wholeCoursePurchase] = await tx
          .select({ id: schema.transactions.id })
          .from(schema.transactions)
          .where(
            and(
              eq(schema.transactions.studentId, transaction.studentId),
              eq(schema.transactions.courseId, transaction.courseId),
              eq(schema.transactions.status, 'completed'),
              sql`NOT EXISTS (SELECT 1 FROM transaction_modules tm WHERE tm.transaction_id = ${schema.transactions.id})`,
            ),
          )
          .limit(1);
        if (!wholeCoursePurchase) {
          await tx
            .update(schema.enrollments)
            .set({ accessType: 'partial' })
            .where(
              and(
                eq(schema.enrollments.studentId, transaction.studentId),
                eq(schema.enrollments.courseId, transaction.courseId),
                eq(schema.enrollments.accessType, 'full'),
              ),
            );
        }
        if (!(await this.hasPaidPurchase(tx, transaction))) {
          await this.releaseEnrollment(tx, transaction);
        }
        return;
      }
    }

    await this.releaseEnrollment(tx, transaction);
  }

  private async hasPaidPurchase(
    tx: Pick<NodePgDatabase<typeof schema>, 'select' | 'update'>,
    transaction: { studentId: string; courseId: number },
  ) {
    const [paid] = await tx
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.studentId, transaction.studentId),
          eq(schema.transactions.courseId, transaction.courseId),
          eq(schema.transactions.status, 'completed'),
          sql`${schema.transactions.amount}::numeric > 0`,
        ),
      )
      .limit(1);
    return !!paid;
  }

  private async releaseEnrollment(
    tx: Pick<NodePgDatabase<typeof schema>, 'select' | 'update'>,
    transaction: { studentId: string; courseId: number },
  ) {
    if (!(await this.hasPaidPurchase(tx, transaction))) {
      await tx
        .update(schema.moduleEnrollments)
        .set({ status: 'refunded' })
        .where(
          and(
            eq(schema.moduleEnrollments.studentId, transaction.studentId),
            eq(schema.moduleEnrollments.courseId, transaction.courseId),
            inArray(schema.moduleEnrollments.status, ['active', 'completed']),
          ),
        );
    }

    await tx
      .update(schema.enrollments)
      .set({ status: 'refunded' })
      .where(
        and(
          eq(schema.enrollments.studentId, transaction.studentId),
          eq(schema.enrollments.courseId, transaction.courseId),
        ),
      );
  }
}
