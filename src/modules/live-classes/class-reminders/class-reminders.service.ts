import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, eq, gte, lte, notInArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { StudentCourseAccessService } from '@shared/student-course-access.service';

const REMINDER_LEAD_MINUTES = 60;

const CATCH_UP_MINUTES = 15;

const MINUTE_MS = 60 * 1000;

const SKIPPED_STATUSES = ['cancelled', 'completed'] as const;

type ReminderKind = (typeof schema.classReminderKindEnum.enumValues)[number];

interface ReminderTarget {
  moduleId: number;
  moduleTitle: string;
  courseId: number;
  courseTitle: string;
  liveStartedAt: Date;
}

@Injectable()
export class ClassRemindersService {
  private readonly logger = new Logger(ClassRemindersService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async sendDueReminders() {
    const now = new Date();

    await this.processBucket(now, REMINDER_LEAD_MINUTES, 't_minus_60');
    await this.processBucket(now, 0, 'start');
  }

  private async processBucket(
    now: Date,
    minutesAhead: number,
    kind: ReminderKind,
  ) {
    const targets = await this.findModulesInWindow(now, minutesAhead);

    for (const target of targets) {
      const claimed = await this.claim(target, kind);
      if (!claimed) continue;

      await this.notifyModuleStudents(target, kind);
    }
  }

  private async findModulesInWindow(
    now: Date,
    minutesAhead: number,
  ): Promise<ReminderTarget[]> {
    const from = new Date(
      now.getTime() + (minutesAhead - CATCH_UP_MINUTES) * MINUTE_MS,
    );
    const to = new Date(now.getTime() + minutesAhead * MINUTE_MS);

    const rows = await this.database
      .select({
        moduleId: schema.courseModules.id,
        moduleTitle: schema.courseModules.title,
        courseId: schema.courseModules.courseId,
        courseTitle: schema.courses.title,
        liveStartedAt: schema.courseModules.liveStartedAt,
      })
      .from(schema.courseModules)
      .innerJoin(
        schema.courses,
        eq(schema.courses.id, schema.courseModules.courseId),
      )
      .where(
        and(
          eq(schema.courseModules.type, 'regular'),
          eq(schema.courseModules.isPublished, true),
          notInArray(schema.courseModules.status, [...SKIPPED_STATUSES]),
          gte(schema.courseModules.liveStartedAt, from),
          lte(schema.courseModules.liveStartedAt, to),
        ),
      );

    return rows.map((row) => ({
      moduleId: row.moduleId,
      moduleTitle: row.moduleTitle,
      courseId: row.courseId,
      courseTitle: row.courseTitle,
      liveStartedAt: row.liveStartedAt as Date,
    }));
  }

  private toLocalDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private toLocalTimeString(date: Date): string {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  private async claim(
    target: ReminderTarget,
    kind: ReminderKind,
  ): Promise<boolean> {
    try {
      const inserted = await this.database
        .insert(schema.classReminderLog)
        .values({
          courseId: target.courseId,
          moduleId: target.moduleId,
          classDate: this.toLocalDateString(target.liveStartedAt),
          kind,
        })
        .onConflictDoNothing({
          target: [
            schema.classReminderLog.moduleId,
            schema.classReminderLog.kind,
          ],
        })
        .returning({ id: schema.classReminderLog.id });
      return inserted.length > 0;
    } catch (error) {
      this.logger.error('Failed to claim class reminder slot', error as Error);
      return false;
    }
  }

  private async notifyModuleStudents(
    target: ReminderTarget,
    kind: ReminderKind,
  ) {
    const studentIds = await this.studentAccess.getModuleAudienceStudentIds(
      target.moduleId,
      target.courseId,
    );

    if (studentIds.length === 0) return;

    this.eventEmitter.emit('class.reminder', {
      moduleId: target.moduleId,
      moduleTitle: target.moduleTitle,
      courseId: target.courseId,
      courseTitle: target.courseTitle,
      startTime: this.toLocalTimeString(target.liveStartedAt),
      kind,
      studentIds,
    });
  }
}
