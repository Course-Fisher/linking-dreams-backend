import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, isNull, lt, notExists, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

const STALE_TTL_HOURS = 24;

@Injectable()
export class TransactionsCleanupService {
  private readonly logger = new Logger(TransactionsCleanupService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async voidStaleTransactions() {
    const cutoff = new Date(Date.now() - STALE_TTL_HOURS * 60 * 60 * 1000);

    const staleIds = await this.database
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.status, 'pending'),
          lt(schema.transactions.createdAt, cutoff),
          isNull(schema.transactions.paymentProofUrl),
          notExists(
            sql`(SELECT 1 FROM ${schema.payments} WHERE ${schema.payments.transactionId} = ${schema.transactions.id} AND ${schema.payments.status} IN ('initiated', 'pending'))`,
          ),
        ),
      );

    if (staleIds.length === 0) return;

    this.logger.log(`Voiding ${staleIds.length} stale pending transaction(s)`);

    for (const { id } of staleIds) {
      await this.database.transaction(async (tx) => {
        await tx
          .delete(schema.couponRedemptions)
          .where(eq(schema.couponRedemptions.transactionId, id));
        await tx
          .delete(schema.transactionModules)
          .where(eq(schema.transactionModules.transactionId, id));
        await tx
          .delete(schema.transactionBundles)
          .where(eq(schema.transactionBundles.transactionId, id));
        await tx
          .update(schema.transactions)
          .set({ status: 'failed' })
          .where(eq(schema.transactions.id, id));
      });
    }
  }
}
