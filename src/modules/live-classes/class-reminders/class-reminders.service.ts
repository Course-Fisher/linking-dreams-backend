import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

const BUCKET_TOLERANCE_MINUTES = 3;

interface ReminderTarget {
  courseId: number;
  courseTitle: string;
  classDate: string;
  startHour: string;
}

@Injectable()
export class ClassRemindersService {
  private readonly logger = new Logger(ClassRemindersService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async sendDueReminders() {
    const now = new Date();

    await this.processBucket(now, 60, 't_minus_60');
    await this.processBucket(now, 0, 'start');
  }

  private async processBucket(
    now: Date,
    minutesAhead: number,
    kind: (typeof schema.classReminderKindEnum.enumValues)[number],
  ) {
    const targets = await this.findCoursesInWindow(now, minutesAhead);

    for (const target of targets) {
      if (await this.isCancelledToday(target.courseId)) continue;

      const claimed = await this.claim(target.courseId, target.classDate, kind);
      if (!claimed) continue;

      await this.notifyEnrolledStudents(target, kind);
    }
  }

  private async findCoursesInWindow(
    now: Date,
    minutesAhead: number,
  ): Promise<ReminderTarget[]> {
    const courses = await this.database
      .select({
        id: schema.courses.id,
        title: schema.courses.title,
        startHour: schema.courses.startHour,
      })
      .from(schema.courses)
      .where(
        and(
          isNotNull(schema.courses.startHour),
          eq(schema.courses.isPublished, true),
        ),
      );

    const classDate = this.toLocalDateString(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    return courses
      .filter((c) => c.startHour !== null)
      .filter((c) => {
        const target = this.timeStringToMinutes(c.startHour as string);
        const delta = target - nowMinutes;
        return Math.abs(delta - minutesAhead) <= BUCKET_TOLERANCE_MINUTES;
      })
      .map((c) => ({
        courseId: c.id,
        courseTitle: c.title,
        classDate,
        startHour: c.startHour as string,
      }));
  }

  private timeStringToMinutes(time: string): number {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  }

  private toLocalDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private async isCancelledToday(courseId: number): Promise<boolean> {
    const latest = await this.database.query.courseModules.findFirst({
      where: and(
        eq(schema.courseModules.courseId, courseId),
        eq(schema.courseModules.type, 'regular'),
      ),
      orderBy: desc(schema.courseModules.order),
      columns: { status: true },
    });

    return latest?.status === 'cancelled';
  }

  private async claim(
    courseId: number,
    classDate: string,
    kind: (typeof schema.classReminderKindEnum.enumValues)[number],
  ): Promise<boolean> {
    try {
      await this.database.insert(schema.classReminderLog).values({
        courseId,
        classDate,
        kind,
      });
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') return false;
      this.logger.error('Failed to claim class reminder slot', error as Error);
      return false;
    }
  }

  private async notifyEnrolledStudents(
    target: ReminderTarget,
    kind: (typeof schema.classReminderKindEnum.enumValues)[number],
  ) {
    const rows = await this.database
      .selectDistinct({ studentId: schema.enrollments.studentId })
      .from(schema.enrollments)
      .where(
        and(
          eq(schema.enrollments.courseId, target.courseId),
          eq(schema.enrollments.status, 'active'),
        ),
      );

    if (rows.length === 0) return;

    this.eventEmitter.emit('class.reminder', {
      courseId: target.courseId,
      courseTitle: target.courseTitle,
      startHour: target.startHour,
      kind,
      studentIds: rows.map((r) => r.studentId),
    });
  }
}
