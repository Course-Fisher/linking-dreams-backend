import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, eq, inArray, isNotNull, lte } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

const PRE_LIVE_STATUSES = ['draft', 'scheduled', 'upcoming'] as const;

type ModuleRef = { id: number; courseId: number; title: string };

@Injectable()
export class ModuleLifecycleService {
  private readonly logger = new Logger(ModuleLifecycleService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async syncModuleStatuses() {
    const now = new Date();
    await this.promoteToLive(now);
    await this.completeLiveClasses(now);
  }

  private async promoteToLive(now: Date) {
    const started = await this.database
      .update(schema.courseModules)
      .set({ status: 'live' })
      .where(
        and(
          eq(schema.courseModules.type, 'regular'),
          eq(schema.courseModules.isPublished, true),
          inArray(schema.courseModules.status, [...PRE_LIVE_STATUSES]),
          isNotNull(schema.courseModules.liveStartedAt),
          lte(schema.courseModules.liveStartedAt, now),
        ),
      )
      .returning({
        id: schema.courseModules.id,
        courseId: schema.courseModules.courseId,
        title: schema.courseModules.title,
      });

    if (started.length === 0) return;

    this.logger.log(`Auto-started ${started.length} class(es)`);
    for (const courseModule of started) {
      this.emitTransition('module.live.started', courseModule);
    }
  }

  private async completeLiveClasses(now: Date) {
    const completed = await this.database
      .update(schema.courseModules)
      .set({ status: 'completed' })
      .where(
        and(
          eq(schema.courseModules.type, 'regular'),
          eq(schema.courseModules.status, 'live'),
          isNotNull(schema.courseModules.liveEndedAt),
          lte(schema.courseModules.liveEndedAt, now),
        ),
      )
      .returning({
        id: schema.courseModules.id,
        courseId: schema.courseModules.courseId,
        title: schema.courseModules.title,
      });

    if (completed.length === 0) return;

    this.logger.log(`Auto-completed ${completed.length} class(es)`);
    for (const courseModule of completed) {
      this.emitTransition('module.live.completed', courseModule);
    }
  }

  private emitTransition(event: string, courseModule: ModuleRef) {
    this.eventEmitter.emit(event, {
      moduleId: courseModule.id,
      courseId: courseModule.courseId,
      moduleTitle: courseModule.title,
    });
  }
}
