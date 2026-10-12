import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { parseRangeEnd, parseRangeStart } from '@utils/date-range.util';
import { discountPercent } from '@utils/discount.util';
import { paginate } from '@utils/pagination.util';
import { MemberScopeService } from '@shared/member-scope.service';
import { PaginationQueryDto } from '@dto/pagination.dto';
import {
  LedgerService,
  OUTSTANDING_ENTRY_TYPES,
} from '../ledger/ledger.service';
import type {
  CreateAdjustmentDto,
  DaybookQueryDto,
  FinanceRangeQueryDto,
} from './dto/finance-query.dto';

const EXPORT_LIMIT = 5000;

interface BalanceRow {
  instructor_id: string;
  name: string;
  email: string;
  earned: string | null;
  refunded: string | null;
  settled: string | null;
  adjustments: string | null;
  gross_sales: string | null;
  sales_count: string | null;
}

interface DaybookRow {
  id: number;
  type: 'sale' | 'refund' | 'payout' | 'adjustment';
  direction: 'credit' | 'debit';
  occurred_at: Date;
  instructor_id: string;
  instructor_name: string;
  course_title: string | null;
  module_title: string | null;
  student_name: string | null;
  gross_amount: string;
  split_percentage: string;
  amount: string;
  note: string | null;
  settlement_id: number | null;
  transaction_id: number | null;
  running_balance: string | null;
}

interface LedgerAccountRow {
  instructor_id: string;
  name: string;
  email: string;
  opening_balance: string | null;
  credits: string | null;
  debits: string | null;
}

function money(value: string | number | null | undefined) {
  const amount = Number(value ?? 0);
  return (Math.abs(amount) < 0.005 ? 0 : amount).toFixed(2);
}

@Injectable()
export class FinanceService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly ledger: LedgerService,
    private readonly eventEmitter: EventEmitter2,
    private readonly memberScope: MemberScopeService,
  ) {}

  private async scopedCourseFilter(session: UserSession, column: SQL) {
    return this.memberScope.courseIdPredicate(
      await this.memberScope.courseCondition(session),
      column,
    );
  }

  private async scopedInstructorFilter(session: UserSession, column: SQL) {
    return this.memberScope.instructorIdPredicate(
      await this.memberScope.courseCondition(session),
      column,
    );
  }

  async getInstructorBalances(
    session: UserSession,
    query: FinanceRangeQueryDto,
  ) {
    const { page = 1, limit = 10, from, to, instructorId } = query;
    const offset = (page - 1) * limit;
    const fromTs = parseRangeStart(from);
    const toTs = parseRangeEnd(to);
    const scopedInstructors = await this.scopedInstructorFilter(
      session,
      sql`i.instructor_id`,
    );

    const result = await this.database.execute(sql`
      WITH instructors AS (
        SELECT DISTINCT c.teacher_id AS instructor_id FROM courses c
        UNION
        SELECT DISTINCT l.instructor_id FROM ledger_entries l
      )
      SELECT
        i.instructor_id,
        u.name,
        u.email,
        COALESCE(SUM(CASE WHEN l.type = 'sale' THEN l.gross_amount END), 0) AS gross_sales,
        COUNT(CASE WHEN l.type = 'sale' THEN 1 END) AS sales_count,
        COALESCE(SUM(CASE WHEN l.type = 'sale' THEN l.amount END), 0) AS earned,
        COALESCE(SUM(CASE WHEN l.type = 'refund' THEN l.amount END), 0) AS refunded,
        COALESCE(SUM(CASE WHEN l.type = 'payout' THEN l.amount END), 0) AS settled,
        COALESCE(SUM(CASE WHEN l.type = 'adjustment'
          THEN CASE WHEN l.direction = 'credit' THEN l.amount ELSE -l.amount END END), 0) AS adjustments
      FROM instructors i
      INNER JOIN "user" u ON u.id = i.instructor_id
      LEFT JOIN ledger_entries l ON l.instructor_id = i.instructor_id
        ${fromTs ? sql`AND l.occurred_at >= ${fromTs}` : sql``}
        ${toTs ? sql`AND l.occurred_at <= ${toTs}` : sql``}
      WHERE TRUE ${instructorId ? sql`AND i.instructor_id = ${instructorId}` : sql``}
        ${scopedInstructors ? sql`AND ${scopedInstructors}` : sql``}
      GROUP BY i.instructor_id, u.name, u.email
      ORDER BY
        (COALESCE(SUM(CASE WHEN l.type = 'sale' THEN l.amount END), 0)
         - COALESCE(SUM(CASE WHEN l.type = 'refund' THEN l.amount END), 0)
         - COALESCE(SUM(CASE WHEN l.type = 'payout' THEN l.amount END), 0)) DESC,
        u.name ASC
      LIMIT ${limit + 1} OFFSET ${offset}
    `);

    const balances = (result.rows as unknown as BalanceRow[]).map((row) => {
      const earned = Number(row.earned ?? 0);
      const grossSales = Number(row.gross_sales ?? 0);
      const refunded = Number(row.refunded ?? 0);
      const settled = Number(row.settled ?? 0);
      const adjustments = Number(row.adjustments ?? 0);
      const net = earned - refunded + adjustments;

      return {
        instructorId: row.instructor_id,
        name: row.name,
        email: row.email,
        grossSales: money(grossSales),
        salesCount: Number(row.sales_count ?? 0),
        platformShare: money(grossSales - earned),
        totalEarned: money(earned),
        totalRefunded: money(refunded),
        totalAdjustments: money(adjustments),
        netEarned: money(net),
        totalSettled: money(settled),
        balanceDue: money(net - settled),
      };
    });

    return paginate(balances, limit, page);
  }

  getInstructorBalance(instructorId: string) {
    return this.ledger.getBalance(instructorId);
  }

  async getPayoutPreview(instructorId: string) {
    const rows = await this.database
      .select({
        type: schema.ledgerEntries.type,
        direction: schema.ledgerEntries.direction,
        amount: schema.ledgerEntries.amount,
      })
      .from(schema.ledgerEntries)
      .where(
        and(
          eq(schema.ledgerEntries.instructorId, instructorId),
          isNull(schema.ledgerEntries.settlementId),
          inArray(schema.ledgerEntries.type, [...OUTSTANDING_ENTRY_TYPES]),
        ),
      );

    const sumWhere = (predicate: (row: (typeof rows)[number]) => boolean) =>
      rows
        .filter(predicate)
        .reduce((total, row) => total + Number(row.amount), 0);

    const sales = sumWhere((row) => row.type === 'sale');
    const clawback = sumWhere((row) => row.type === 'refund');
    const creditAdjustments = sumWhere(
      (row) => row.type === 'adjustment' && row.direction === 'credit',
    );
    const debitAdjustments = sumWhere(
      (row) => row.type === 'adjustment' && row.direction === 'debit',
    );

    const unsettled = sales + creditAdjustments - clawback - debitAdjustments;
    const balance = await this.ledger.getBalance(instructorId);
    const payable = Number(balance.balanceDue);

    return {
      instructorId,
      entryCount: rows.length,
      saleCount: rows.filter((row) => row.type === 'sale').length,
      sales: money(sales),
      clawback: money(clawback),
      adjustments: money(creditAdjustments - debitAdjustments),
      partlyReleased: money(Math.max(unsettled - payable, 0)),
      payable: money(payable),
      canRelease: payable > 0,
    };
  }

  async getSettlementHistory(
    instructorId: string,
    query: PaginationQueryDto & { from?: string; to?: string },
  ) {
    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;
    const from = parseRangeStart(query.from);
    const to = parseRangeEnd(query.to);

    const rows = await this.database.query.settlements.findMany({
      where: and(
        eq(schema.settlements.instructorId, instructorId),
        from ? gte(schema.settlements.createdAt, from) : undefined,
        to ? lte(schema.settlements.createdAt, to) : undefined,
      ),
      orderBy: [desc(schema.settlements.createdAt)],
      limit: limit + 1,
      offset,
      with: { releasedBy: { columns: { name: true } } },
    });

    const breakdowns = await this.database
      .select({
        settlementId: schema.ledgerEntries.settlementId,
        type: schema.ledgerEntries.type,
        count: sql<number>`COUNT(*)::int`,
        total: sql<string>`COALESCE(SUM(${schema.ledgerEntries.amount}), 0)`,
      })
      .from(schema.ledgerEntries)
      .where(eq(schema.ledgerEntries.instructorId, instructorId))
      .groupBy(schema.ledgerEntries.settlementId, schema.ledgerEntries.type);

    const bySettlement = new Map<
      number,
      { saleCount: number; sales: string; clawback: string }
    >();
    for (const row of breakdowns) {
      if (row.settlementId === null || row.type === 'payout') continue;
      const current = bySettlement.get(row.settlementId) ?? {
        saleCount: 0,
        sales: '0.00',
        clawback: '0.00',
      };
      if (row.type === 'sale') {
        current.saleCount = row.count;
        current.sales = money(row.total);
      } else if (row.type === 'refund') {
        current.clawback = money(row.total);
      }
      bySettlement.set(row.settlementId, current);
    }

    const settlements = rows.map((row) => {
      const breakdown = bySettlement.get(row.id);
      return {
        id: row.id,
        instructorId: row.instructorId,
        amount: row.amount,
        releasedBy: row.releasedBy,
        createdAt: row.createdAt,
        saleCount: breakdown?.saleCount ?? 0,
        sales: breakdown?.sales ?? '0.00',
        clawback: breakdown?.clawback ?? '0.00',
        invoiceImage: row.invoiceImage,
      };
    });

    return paginate(settlements, limit, page);
  }

  async getDaybook(session: UserSession, query: DaybookQueryDto) {
    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;
    const rows = await this.queryDaybook(session, query, limit + 1, offset);
    return paginate(rows, limit, page);
  }

  exportDaybook(session: UserSession, query: DaybookQueryDto) {
    return this.queryDaybook(session, query, EXPORT_LIMIT, 0);
  }

  async getDaybookSummary(session: UserSession, query: DaybookQueryDto) {
    const { from, to, instructorId, type, courseId } = query;
    const scopedCourses = await this.scopedCourseFilter(
      session,
      sql`${schema.ledgerEntries.courseId}`,
    );
    const fromTs = parseRangeStart(from);
    const toTs = parseRangeEnd(to);

    const [row] = await this.database
      .select({
        entryCount: sql<number>`COUNT(*)::int`,
        grossSales: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'sale' THEN ${schema.ledgerEntries.grossAmount} END), 0)`,
        sales: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'sale' THEN ${schema.ledgerEntries.amount} END), 0)`,
        refunds: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'refund' THEN ${schema.ledgerEntries.amount} END), 0)`,
        payouts: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'payout' THEN ${schema.ledgerEntries.amount} END), 0)`,
        adjustments: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'adjustment' THEN (CASE WHEN ${schema.ledgerEntries.direction} = 'credit' THEN ${schema.ledgerEntries.amount} ELSE -${schema.ledgerEntries.amount} END) END), 0)`,
      })
      .from(schema.ledgerEntries)
      .where(
        and(
          instructorId
            ? eq(schema.ledgerEntries.instructorId, instructorId)
            : undefined,
          courseId ? eq(schema.ledgerEntries.courseId, courseId) : undefined,
          scopedCourses,
          type ? eq(schema.ledgerEntries.type, type) : undefined,
          fromTs
            ? sql`${schema.ledgerEntries.occurredAt} >= ${fromTs}`
            : undefined,
          toTs ? sql`${schema.ledgerEntries.occurredAt} <= ${toTs}` : undefined,
        ),
      );

    const sales = Number(row?.sales ?? 0);
    const refunds = Number(row?.refunds ?? 0);
    const adjustments = Number(row?.adjustments ?? 0);

    return {
      entryCount: row?.entryCount ?? 0,
      grossSales: money(row?.grossSales),
      earned: money(sales),
      refunds: money(refunds),
      payouts: money(row?.payouts),
      adjustments: money(adjustments),
      platformShare: money(Number(row?.grossSales ?? 0) - sales),
      netMovement: money(sales - refunds + adjustments),
    };
  }

  private async queryDaybook(
    session: UserSession,
    query: DaybookQueryDto,
    limit: number,
    offset: number,
  ) {
    const { from, to, instructorId, type, courseId, settlementId } = query;
    const fromTs = parseRangeStart(from);
    const toTs = parseRangeEnd(to);
    const scopedCourses = await this.scopedCourseFilter(
      session,
      sql`course_id`,
    );

    const runningBalance = instructorId
      ? sql`SUM(CASE WHEN l.direction = 'credit' THEN l.amount ELSE -l.amount END)
            OVER (PARTITION BY l.instructor_id ORDER BY l.occurred_at, l.id
                  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`
      : sql`NULL`;

    const result = await this.database.execute(sql`
      WITH entries AS (
        SELECT
          l.id,
          l.type,
          l.direction,
          l.occurred_at,
          l.instructor_id,
          l.course_id,
          iu.name AS instructor_name,
          c.title AS course_title,
          cm.title AS module_title,
          su.name AS student_name,
          l.gross_amount,
          l.split_percentage,
          l.amount,
          l.note,
          l.settlement_id,
          l.transaction_id,
          ${runningBalance} AS running_balance
        FROM ledger_entries l
        INNER JOIN "user" iu ON iu.id = l.instructor_id
        LEFT JOIN courses c ON c.id = l.course_id
        LEFT JOIN course_modules cm ON cm.id = l.module_id
        LEFT JOIN "user" su ON su.id = l.student_id
        ${instructorId ? sql`WHERE l.instructor_id = ${instructorId}` : sql``}
      )
      SELECT * FROM entries
      WHERE TRUE
        ${fromTs ? sql`AND occurred_at >= ${fromTs}` : sql``}
        ${toTs ? sql`AND occurred_at <= ${toTs}` : sql``}
        ${type ? sql`AND type = ${type}` : sql``}
        ${courseId ? sql`AND course_id = ${courseId}` : sql``}
        ${settlementId ? sql`AND settlement_id = ${settlementId}` : sql``}
        ${scopedCourses ? sql`AND ${scopedCourses}` : sql``}
      ORDER BY occurred_at DESC, id DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    return (result.rows as unknown as DaybookRow[]).map((row) => ({
      id: row.id,
      type: row.type,
      direction: row.direction,
      occurredAt: row.occurred_at,
      instructorId: row.instructor_id,
      instructorName: row.instructor_name,
      courseTitle: row.course_title,
      moduleTitle: row.module_title,
      studentName: row.student_name,
      grossAmount: money(row.gross_amount),
      splitPercentage: money(row.split_percentage),
      amount: money(row.amount),
      note: row.note,
      settlementId: row.settlement_id,
      transactionId: row.transaction_id,
      runningBalance:
        row.running_balance === null ? null : money(row.running_balance),
      isSettled: row.settlement_id !== null,
    }));
  }

  async getLedger(session: UserSession, query: FinanceRangeQueryDto) {
    const { page = 1, limit = 10, from, to, instructorId } = query;
    const offset = (page - 1) * limit;
    const fromTs = parseRangeStart(from);
    const toTs = parseRangeEnd(to);
    const scopedInstructors = await this.scopedInstructorFilter(
      session,
      sql`u.id`,
    );

    const result = await this.database.execute(sql`
      SELECT
        u.id AS instructor_id,
        u.name,
        u.email,
        COALESCE(SUM(
          CASE WHEN ${fromTs ? sql`l.occurred_at < ${fromTs}` : sql`FALSE`}
          THEN CASE WHEN l.direction = 'credit' THEN l.amount ELSE -l.amount END END
        ), 0) AS opening_balance,
        COALESCE(SUM(
          CASE WHEN l.direction = 'credit'
            ${fromTs ? sql`AND l.occurred_at >= ${fromTs}` : sql``}
            ${toTs ? sql`AND l.occurred_at <= ${toTs}` : sql``}
          THEN l.amount END
        ), 0) AS credits,
        COALESCE(SUM(
          CASE WHEN l.direction = 'debit'
            ${fromTs ? sql`AND l.occurred_at >= ${fromTs}` : sql``}
            ${toTs ? sql`AND l.occurred_at <= ${toTs}` : sql``}
          THEN l.amount END
        ), 0) AS debits
      FROM "user" u
      INNER JOIN (
        SELECT DISTINCT teacher_id AS instructor_id FROM courses
        UNION
        SELECT DISTINCT instructor_id FROM ledger_entries
      ) i ON i.instructor_id = u.id
      LEFT JOIN ledger_entries l ON l.instructor_id = u.id
      WHERE TRUE
        ${instructorId ? sql`AND u.id = ${instructorId}` : sql``}
        ${scopedInstructors ? sql`AND ${scopedInstructors}` : sql``}
      GROUP BY u.id, u.name, u.email
      ORDER BY u.name ASC
      LIMIT ${limit + 1} OFFSET ${offset}
    `);

    const accounts = (result.rows as unknown as LedgerAccountRow[]).map(
      (row) => {
        const opening = Number(row.opening_balance ?? 0);
        const credits = Number(row.credits ?? 0);
        const debits = Number(row.debits ?? 0);

        return {
          instructorId: row.instructor_id,
          name: row.name,
          email: row.email,
          openingBalance: money(opening),
          credits: money(credits),
          debits: money(debits),
          closingBalance: money(opening + credits - debits),
        };
      },
    );

    return paginate(accounts, limit, page);
  }

  async releasePayment(
    instructorId: string,
    releasedById: string,
    options?: { invoiceImage?: string; amount?: number },
  ) {
    const settlement = await this.database.transaction(async (tx) => {
      const outstanding = await this.ledger.getOutstandingEntries(
        instructorId,
        tx,
      );
      const balance = await this.ledger.getBalance(instructorId, tx);
      const payable = Number(balance.balanceDue);

      if (outstanding.length === 0 || payable === 0) {
        throw new ConflictException('Nothing to release');
      }

      if (payable < 0) {
        throw new ConflictException(
          'This account is not in credit, refunds exceed unpaid earnings',
        );
      }

      const amount = options?.amount ?? payable;
      if (amount > payable + 0.005) {
        throw new BadRequestException(
          `Amount exceeds the balance due (${payable.toFixed(2)})`,
        );
      }

      const isFullRelease = amount >= payable - 0.005;
      const entryIds: number[] = [];
      if (isFullRelease) {
        entryIds.push(...outstanding.map((entry) => entry.id));
      } else {
        let covered = 0;
        for (const entry of outstanding) {
          const next =
            entry.direction === 'credit'
              ? covered + Number(entry.amount)
              : covered - Number(entry.amount);
          if (next > amount + 0.005) break;
          covered = next;
          entryIds.push(entry.id);
        }
      }

      const [settlement] = await tx
        .insert(schema.settlements)
        .values({
          instructorId,
          amount: amount.toFixed(2),
          releasedById,
          invoiceImage: options?.invoiceImage,
        })
        .returning();

      await this.ledger.recordPayout(
        {
          instructorId,
          settlementId: settlement.id,
          amount,
          entryIds,
        },
        tx,
      );

      return settlement;
    });

    this.eventEmitter.emit('payout.released', {
      instructorId,
      settlementId: settlement.id,
      amount: settlement.amount,
      releasedById,
    });

    return settlement;
  }

  private ledgerRangeConditions(
    instructorId: string,
    query: { from?: string; to?: string },
  ) {
    const from = parseRangeStart(query.from);
    const to = parseRangeEnd(query.to);
    return [
      eq(schema.ledgerEntries.instructorId, instructorId),
      ...(from ? [gte(schema.ledgerEntries.occurredAt, from)] : []),
      ...(to ? [lte(schema.ledgerEntries.occurredAt, to)] : []),
    ];
  }

  async getInstructorEarnings(
    instructorId: string,
    query: { from?: string; to?: string },
  ) {
    const [instructor, entries] = await Promise.all([
      this.database.query.user.findFirst({
        where: eq(schema.user.id, instructorId),
        columns: { id: true, name: true, email: true },
      }),
      this.database
        .select({
          courseId: schema.ledgerEntries.courseId,
          transactionId: schema.ledgerEntries.transactionId,
          type: schema.ledgerEntries.type,
          studentId: schema.ledgerEntries.studentId,
          studentName: schema.user.name,
          occurredAt: sql<Date>`MIN(${schema.ledgerEntries.occurredAt})`,
          paidAmount: sql<string>`SUM(${schema.ledgerEntries.grossAmount})`,
          share: sql<string>`SUM(${schema.ledgerEntries.amount})`,
          splitPercentage: sql<string>`MAX(${schema.ledgerEntries.splitPercentage})`,
        })
        .from(schema.ledgerEntries)
        .leftJoin(
          schema.user,
          eq(schema.user.id, schema.ledgerEntries.studentId),
        )
        .where(
          and(
            ...this.ledgerRangeConditions(instructorId, query),
            inArray(schema.ledgerEntries.type, ['sale', 'refund']),
          ),
        )
        .groupBy(
          schema.ledgerEntries.courseId,
          schema.ledgerEntries.transactionId,
          schema.ledgerEntries.type,
          schema.ledgerEntries.studentId,
          schema.user.name,
        )
        .orderBy(asc(sql`MIN(${schema.ledgerEntries.occurredAt})`)),
    ]);

    const rangeFrom = parseRangeStart(query.from);
    const rangeTo = parseRangeEnd(query.to);
    const couponDate = sql<Date>`COALESCE(${schema.transactions.reviewedAt}, ${schema.transactions.createdAt})`;
    const couponEnrollments = await this.database
      .select({
        courseId: schema.transactions.courseId,
        transactionId: schema.transactions.id,
        studentId: schema.transactions.studentId,
        studentName: schema.user.name,
        occurredAt: couponDate,
        splitPercentage: schema.courses.splitPercentage,
      })
      .from(schema.transactions)
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.transactions.courseId),
      )
      .leftJoin(schema.user, eq(schema.user.id, schema.transactions.studentId))
      .where(
        and(
          eq(schema.courses.teacherId, instructorId),
          eq(schema.transactions.status, 'completed'),
          isNotNull(schema.transactions.couponId),
          sql`${schema.transactions.amount}::numeric = 0`,
          ...(rangeFrom ? [sql`${couponDate} >= ${rangeFrom}`] : []),
          ...(rangeTo ? [sql`${couponDate} <= ${rangeTo}`] : []),
        ),
      );

    const allEntries = [
      ...entries,
      ...couponEnrollments.map((row) => ({
        courseId: row.courseId,
        transactionId: row.transactionId,
        type: 'sale' as const,
        studentId: row.studentId,
        studentName: row.studentName,
        occurredAt: new Date(row.occurredAt),
        paidAmount: '0',
        share: '0',
        splitPercentage: row.splitPercentage ?? '0',
      })),
    ].sort(
      (a, b) =>
        new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime(),
    );

    const transactionIds = [
      ...new Set(
        allEntries
          .map((e) => e.transactionId)
          .filter((id): id is number => !!id),
      ),
    ];
    const discounts = transactionIds.length
      ? await this.database
          .select({
            id: schema.transactions.id,
            originalAmount: schema.transactions.originalAmount,
            discountAmount: schema.transactions.discountAmount,
            couponCode: schema.coupons.code,
          })
          .from(schema.transactions)
          .leftJoin(
            schema.coupons,
            eq(schema.coupons.id, schema.transactions.couponId),
          )
          .where(inArray(schema.transactions.id, transactionIds))
      : [];
    const discountByTransaction = new Map(discounts.map((d) => [d.id, d]));

    const courseIds = [
      ...new Set(
        allEntries.map((e) => e.courseId).filter((id): id is number => !!id),
      ),
    ];
    const courses = courseIds.length
      ? await this.database
          .select({
            id: schema.courses.id,
            title: schema.courses.title,
            startTime: schema.courses.startTime,
            endTime: schema.courses.endTime,
            isFree: schema.courses.isFree,
            price: schema.courses.price,
            discountedPrice: schema.courses.discountedPrice,
          })
          .from(schema.courses)
          .where(inArray(schema.courses.id, courseIds))
      : [];
    const courseById = new Map(courses.map((c) => [c.id, c]));

    const grouped = new Map<number | null, typeof allEntries>();
    for (const entry of allEntries) {
      const list = grouped.get(entry.courseId) ?? [];
      list.push(entry);
      grouped.set(entry.courseId, list);
    }

    let grandTotal = 0;
    const courseBlocks = [...grouped.entries()].map(([courseId, list]) => {
      const course = courseId === null ? undefined : courseById.get(courseId);
      const fullFee =
        !course || course.isFree
          ? 0
          : Number(course.discountedPrice) > 0
            ? Number(course.discountedPrice)
            : Number(course.price ?? 0);
      const rows = list.map((entry) => {
        const sign = entry.type === 'refund' ? -1 : 1;
        const discount =
          entry.transactionId === null
            ? undefined
            : discountByTransaction.get(entry.transactionId);
        return {
          transactionId: entry.transactionId,
          type: entry.type,
          studentId: entry.studentId,
          studentName: entry.studentName ?? null,
          date: entry.occurredAt,
          paidAmount: money(Number(entry.paidAmount)),
          splitPercentage: money(entry.splitPercentage),
          amount: money(sign * Number(entry.share)),
          originalAmount: money(discount?.originalAmount ?? entry.paidAmount),
          discountAmount: money(discount?.discountAmount),
          discountPercent: discountPercent(
            discount?.originalAmount,
            discount?.discountAmount,
          ),
          couponCode: discount?.couponCode ?? null,
        };
      });
      const total = rows.reduce((sum, row) => sum + Number(row.amount), 0);
      grandTotal += total;
      return {
        courseId,
        title: course?.title ?? 'Deleted course',
        startsAt: course?.startTime ?? null,
        endsAt: course?.endTime ?? null,
        fullFee: money(fullFee),
        rows,
        total: money(total),
      };
    });

    return {
      instructor: instructor ?? { id: instructorId, name: null, email: null },
      from: query.from ?? null,
      to: query.to ?? null,
      courses: courseBlocks,
      grandTotal: money(grandTotal),
    };
  }

  async getInstructorBalanceHistory(
    instructorId: string,
    query: { from?: string; to?: string },
  ) {
    const signed = sql<string>`SUM(CASE WHEN ${schema.ledgerEntries.direction} = 'credit' THEN ${schema.ledgerEntries.amount} ELSE -${schema.ledgerEntries.amount} END)`;
    const conditions = this.ledgerRangeConditions(instructorId, query);

    const [instructor, courseRows, payouts, adjustments, balance] =
      await Promise.all([
        this.database.query.user.findFirst({
          where: eq(schema.user.id, instructorId),
          columns: { id: true, name: true, email: true },
        }),
        this.database
          .select({
            courseId: schema.ledgerEntries.courseId,
            title: schema.courses.title,
            startTime: schema.courses.startTime,
            endTime: schema.courses.endTime,
            firstAt: sql<Date>`MIN(${schema.ledgerEntries.occurredAt})`,
            net: signed,
          })
          .from(schema.ledgerEntries)
          .leftJoin(
            schema.courses,
            eq(schema.courses.id, schema.ledgerEntries.courseId),
          )
          .where(
            and(
              ...conditions,
              inArray(schema.ledgerEntries.type, ['sale', 'refund']),
            ),
          )
          .groupBy(
            schema.ledgerEntries.courseId,
            schema.courses.title,
            schema.courses.startTime,
            schema.courses.endTime,
          )
          .orderBy(asc(sql`MIN(${schema.ledgerEntries.occurredAt})`)),
        this.database
          .select({
            settlementId: schema.ledgerEntries.settlementId,
            occurredAt: schema.ledgerEntries.occurredAt,
            amount: schema.ledgerEntries.amount,
            invoiceImage: schema.settlements.invoiceImage,
          })
          .from(schema.ledgerEntries)
          .leftJoin(
            schema.settlements,
            eq(schema.settlements.id, schema.ledgerEntries.settlementId),
          )
          .where(and(...conditions, eq(schema.ledgerEntries.type, 'payout')))
          .orderBy(asc(schema.ledgerEntries.occurredAt)),
        this.database
          .select({ net: signed })
          .from(schema.ledgerEntries)
          .where(
            and(...conditions, eq(schema.ledgerEntries.type, 'adjustment')),
          ),
        this.ledger.getBalance(instructorId),
      ]);

    const courseLines = courseRows.map((row) => ({
      kind: 'course' as const,
      courseId: row.courseId,
      settlementId: null,
      particular: row.title ?? 'Deleted course',
      startsAt: row.startTime ?? null,
      endsAt: row.endTime ?? null,
      date: row.firstAt,
      invoiceImage: null,
      amount: money(row.net),
    }));
    const adjustmentNet = Number(adjustments[0]?.net ?? 0);
    const adjustmentLines =
      adjustmentNet !== 0
        ? [
            {
              kind: 'adjustment' as const,
              courseId: null,
              settlementId: null,
              particular: 'Adjustments',
              startsAt: null,
              endsAt: null,
              date: null,
              invoiceImage: null,
              amount: money(adjustmentNet),
            },
          ]
        : [];
    const releaseLines = payouts.map((row) => ({
      kind: 'release' as const,
      courseId: null,
      settlementId: row.settlementId,
      particular: 'Released',
      startsAt: null,
      endsAt: null,
      date: row.occurredAt,
      invoiceImage: row.invoiceImage ?? null,
      amount: money(-Number(row.amount)),
    }));

    const lines = [...courseLines, ...adjustmentLines, ...releaseLines];
    const totalEarned = [...courseLines, ...adjustmentLines].reduce(
      (sum, line) => sum + Number(line.amount),
      0,
    );
    const totalReleased = payouts.reduce(
      (sum, row) => sum + Number(row.amount),
      0,
    );

    return {
      instructor: instructor ?? { id: instructorId, name: null, email: null },
      from: query.from ?? null,
      to: query.to ?? null,
      lines,
      totalEarned: money(totalEarned),
      totalReleased: money(totalReleased),
      periodBalance: money(totalEarned - totalReleased),
      balanceDue: balance.balanceDue,
    };
  }

  createAdjustment(dto: CreateAdjustmentDto, createdById: string) {
    return this.ledger.recordAdjustment({
      instructorId: dto.instructorId,
      direction: dto.direction,
      amount: dto.amount,
      note: dto.note,
      createdById,
    });
  }
}
