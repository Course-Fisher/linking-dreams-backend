import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

export type LedgerExecutor = Pick<
  NodePgDatabase<typeof schema>,
  'insert' | 'select' | 'update' | 'execute'
>;

export type LedgerSourceType =
  (typeof schema.ledgerSourceTypeEnum.enumValues)[number];

interface SaleInput {
  instructorId: string;
  grossAmount: string | number;
  splitPercentage: string | number | null;
  courseId: number;
  moduleId?: number;
  studentId?: string;
  transactionId?: number;
  sourceType: Extract<
    LedgerSourceType,
    'transaction' | 'enrollment' | 'module_enrollment'
  >;
  sourceId: number | string;
  shareAmount?: string;
  occurredAt?: Date;
}

interface RefundInput {
  instructorId: string;
  grossAmount: string | number;
  courseId: number;
  studentId?: string;
  transactionId?: number;
  sourceId: number | string;
  occurredAt?: Date;
  note?: string;
}

interface AdjustmentInput {
  instructorId: string;
  direction: 'credit' | 'debit';
  amount: string | number;
  note: string;
  createdById: string;
  courseId?: number;
  occurredAt?: Date;
}

function money(value: string | number | null | undefined): string {
  const amount = Number(value ?? 0);
  return (Math.abs(amount) < 0.005 ? 0 : amount).toFixed(2);
}

export function share(
  grossAmount: string | number,
  splitPercentage: string | number,
) {
  const paisa = Math.round(Number(grossAmount) * 100);
  const basisPoints = Math.round(Number(splitPercentage) * 100);
  return (Math.round((paisa * basisPoints) / 10000) / 100).toFixed(2);
}

export const OUTSTANDING_ENTRY_TYPES = [
  'sale',
  'refund',
  'adjustment',
] as const;

@Injectable()
export class LedgerService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async recordSale(input: SaleInput, tx: LedgerExecutor = this.database) {
    const gross = money(input.grossAmount);
    if (Number(gross) <= 0) return null;

    const split = money(input.splitPercentage);
    const amount =
      input.shareAmount !== undefined
        ? money(input.shareAmount)
        : share(gross, split);

    const [entry] = await tx
      .insert(schema.ledgerEntries)
      .values({
        instructorId: input.instructorId,
        type: 'sale',
        direction: 'credit',
        grossAmount: gross,
        splitPercentage: split,
        amount,
        courseId: input.courseId,
        moduleId: input.moduleId,
        studentId: input.studentId,
        transactionId: input.transactionId,
        sourceType: input.sourceType,
        sourceId: String(input.sourceId),
        occurredAt: input.occurredAt ?? new Date(),
      })
      .onConflictDoNothing({
        target: [
          schema.ledgerEntries.sourceType,
          schema.ledgerEntries.sourceId,
          schema.ledgerEntries.type,
        ],
      })
      .returning();

    return entry ?? null;
  }

  async recordRefund(input: RefundInput, tx: LedgerExecutor = this.database) {
    const gross = money(input.grossAmount);
    if (Number(gross) <= 0) return null;

    const split = await this.resolveOriginalSplit(input, tx);
    const amount = share(gross, split);

    const [entry] = await tx
      .insert(schema.ledgerEntries)
      .values({
        instructorId: input.instructorId,
        type: 'refund',
        direction: 'debit',
        grossAmount: gross,
        splitPercentage: split,
        amount,
        courseId: input.courseId,
        studentId: input.studentId,
        transactionId: input.transactionId,
        sourceType: 'refund_request',
        sourceId: String(input.sourceId),
        note: input.note,
        occurredAt: input.occurredAt ?? new Date(),
      })
      .onConflictDoNothing({
        target: [
          schema.ledgerEntries.sourceType,
          schema.ledgerEntries.sourceId,
          schema.ledgerEntries.type,
        ],
      })
      .returning();

    return entry ?? null;
  }

  private async resolveOriginalSplit(
    input: RefundInput,
    tx: LedgerExecutor,
  ): Promise<string> {
    if (input.transactionId) {
      const [original] = await tx
        .select({ splitPercentage: schema.ledgerEntries.splitPercentage })
        .from(schema.ledgerEntries)
        .where(
          and(
            eq(schema.ledgerEntries.transactionId, input.transactionId),
            eq(schema.ledgerEntries.type, 'sale'),
          ),
        )
        .limit(1);
      if (original) return money(original.splitPercentage);
    }

    const [course] = await tx
      .select({ splitPercentage: schema.courses.splitPercentage })
      .from(schema.courses)
      .where(eq(schema.courses.id, input.courseId))
      .limit(1);

    return money(course?.splitPercentage);
  }

  async recordAdjustment(
    input: AdjustmentInput,
    tx: LedgerExecutor = this.database,
  ) {
    const amount = money(input.amount);

    const [entry] = await tx
      .insert(schema.ledgerEntries)
      .values({
        instructorId: input.instructorId,
        type: 'adjustment',
        direction: input.direction,
        grossAmount: amount,
        splitPercentage: '100.00',
        amount,
        courseId: input.courseId,
        sourceType: 'manual',
        sourceId: crypto.randomUUID(),
        createdById: input.createdById,
        note: input.note,
        occurredAt: input.occurredAt ?? new Date(),
      })
      .returning();

    return entry;
  }

  async getBalance(instructorId: string, tx: LedgerExecutor = this.database) {
    const [row] = await tx
      .select({
        earned: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'sale' THEN ${schema.ledgerEntries.amount} END), 0)`,
        refunded: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'refund' THEN ${schema.ledgerEntries.amount} END), 0)`,
        settled: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'payout' THEN ${schema.ledgerEntries.amount} END), 0)`,
        adjustments: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'adjustment' THEN (CASE WHEN ${schema.ledgerEntries.direction} = 'credit' THEN ${schema.ledgerEntries.amount} ELSE -${schema.ledgerEntries.amount} END) END), 0)`,
        gross: sql<string>`COALESCE(SUM(CASE WHEN ${schema.ledgerEntries.type} = 'sale' THEN ${schema.ledgerEntries.grossAmount} END), 0)`,
        salesCount: sql<number>`COUNT(*) FILTER (WHERE ${schema.ledgerEntries.type} = 'sale')::int`,
      })
      .from(schema.ledgerEntries)
      .where(eq(schema.ledgerEntries.instructorId, instructorId));

    const earned = Number(row?.earned ?? 0);
    const refunded = Number(row?.refunded ?? 0);
    const settled = Number(row?.settled ?? 0);
    const adjustments = Number(row?.adjustments ?? 0);

    return {
      instructorId,
      grossSales: money(row?.gross),
      salesCount: Number(row?.salesCount ?? 0),
      platformShare: money(Number(row?.gross ?? 0) - earned),
      totalEarned: money(earned),
      totalRefunded: money(refunded),
      totalAdjustments: money(adjustments),
      totalSettled: money(settled),
      netEarned: money(earned - refunded + adjustments),
      balanceDue: money(earned - refunded + adjustments - settled),
    };
  }

  async getOutstandingEntries(
    instructorId: string,
    tx: LedgerExecutor = this.database,
  ) {
    return tx
      .select({
        id: schema.ledgerEntries.id,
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
      )
      .orderBy(schema.ledgerEntries.occurredAt, schema.ledgerEntries.id)
      .for('update');
  }

  payableOf(
    entries: { direction: 'credit' | 'debit'; amount: string }[],
  ): number {
    return entries.reduce(
      (sum, entry) =>
        entry.direction === 'credit'
          ? sum + Number(entry.amount)
          : sum - Number(entry.amount),
      0,
    );
  }

  async recordPayout(
    input: {
      instructorId: string;
      settlementId: number;
      amount: string | number;
      entryIds: number[];
      occurredAt?: Date;
    },
    tx: LedgerExecutor = this.database,
  ) {
    if (input.entryIds.length > 0) {
      await tx
        .update(schema.ledgerEntries)
        .set({ settlementId: input.settlementId })
        .where(inArray(schema.ledgerEntries.id, input.entryIds));
    }

    const [entry] = await tx
      .insert(schema.ledgerEntries)
      .values({
        instructorId: input.instructorId,
        type: 'payout',
        direction: 'debit',
        grossAmount: money(input.amount),
        splitPercentage: '100.00',
        amount: money(input.amount),
        sourceType: 'settlement',
        sourceId: String(input.settlementId),
        settlementId: input.settlementId,
        occurredAt: input.occurredAt ?? new Date(),
      })
      .returning();

    return entry;
  }
}
