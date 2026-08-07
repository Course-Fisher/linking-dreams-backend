import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, lt } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { activityLogs, schema } from '@db/schema';

const DEFAULT_RETENTION_DAYS = 365;

@Injectable()
export class ActivityRetentionService {
  private readonly logger = new Logger(ActivityRetentionService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly config: ConfigService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async prune(): Promise<void> {
    const days = Number(
      this.config.get('ACTIVITY_RETENTION_DAYS') ?? DEFAULT_RETENTION_DAYS,
    );
    if (!Number.isFinite(days) || days <= 0) return;

    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    try {
      const deleted = await this.database
        .delete(activityLogs)
        .where(
          and(
            lt(activityLogs.createdAt, cutoff),
            eq(activityLogs.isSecurityEvent, false),
          ),
        )
        .returning({ id: activityLogs.id });

      if (deleted.length > 0) {
        this.logger.log(
          `Pruned ${deleted.length} activity rows older than ${days} days`,
        );
      }
    } catch (error) {
      this.logger.warn(
        'Failed to prune activity logs',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
