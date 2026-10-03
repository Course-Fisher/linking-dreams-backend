import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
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

function parseRangeStart(value?: string) {
  return value ? new Date(value) : null;
}

function parseRangeEnd(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
}

function money(value: string | number | null | undefined) {
  return Number(value ?? 0).toFixed(2);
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

    const payable = sales + creditAdjustments - clawback - debitAdjustments;

    return {
      instructorId,
      entryCount: rows.length,
      saleCount: rows.filter((row) => row.type === 'sale').length,
      sales: money(sales),
      clawback: money(clawback),
      adjustments: money(creditAdjustments - debitAdjustments),
      payable: money(payable),
      canRelease: payable > 0,
    };
  }

  async getSettlementHistory(instructorId: string, query: PaginationQueryDto) {
    const { page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;

    const rows = await this.database.query.settlements.findMany({
      where: eq(schema.settlements.instructorId, instructorId),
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
    invoice?: { invoiceImage?: string },
  ) {
    const settlement = await this.database.transaction(async (tx) => {
      const outstanding = await this.ledger.getOutstandingEntries(
        instructorId,
        tx,
      );

      if (outstanding.length === 0) {
        throw new ConflictException('Nothing to release');
      }

      const payable = this.ledger.payableOf(outstanding);

      if (payable <= 0) {
        throw new ConflictException(
          'This account is not in credit, refunds exceed unpaid earnings',
        );
      }

      const [settlement] = await tx
        .insert(schema.settlements)
        .values({
          instructorId,
          amount: payable.toFixed(2),
          releasedById,
          invoiceImage: invoice?.invoiceImage,
        })
        .returning();

      await this.ledger.recordPayout(
        {
          instructorId,
          settlementId: settlement.id,
          amount: payable,
          entryIds: outstanding.map((entry) => entry.id),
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
