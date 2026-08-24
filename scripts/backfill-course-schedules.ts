import 'dotenv/config';
import '../src/config/timezone';
import { asc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../src/common/database/schema';

const DEFAULT_START_HOUR = '09:00:00';
const DEFAULT_END_HOUR = '10:00:00';
const DEFAULT_RUN_MONTHS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = 7;
const MIN_SPACING_DAYS = 1;
const SLOT_TYPES = new Set(['offer', 'payment', 'notification', 'ad']);
const PRESERVED_STATUSES = new Set(['cancelled']);

function startOfDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function atHour(date: Date, hour: string): Date {
  const [h = 0, m = 0, s = 0] = hour.split(':').map(Number);
  const next = new Date(date);
  next.setHours(h, m, s, 0);
  return next;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function hourSpanMs(startHour: string, endHour: string): number {
  const span =
    atHour(new Date(0), endHour).getTime() -
    atHour(new Date(0), startHour).getTime();
  return span > 0 ? span : 60 * 60 * 1000;
}

type DerivedStatus = 'completed' | 'live' | 'scheduled' | 'upcoming';

function deriveStatuses(
  windows: { liveStartedAt: Date; liveEndedAt: Date }[],
  now: Date,
): DerivedStatus[] {
  let nextUpTaken = false;
  return windows.map(({ liveStartedAt, liveEndedAt }) => {
    if (liveEndedAt <= now) return 'completed';
    if (liveStartedAt <= now) return 'live';
    if (!nextUpTaken) {
      nextUpTaken = true;
      return 'scheduled';
    }
    return 'upcoming';
  });
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  const now = new Date();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  let coursesUpdated = 0;
  let modulesUpdated = 0;
  let statusesUpdated = 0;
  const statusTally: Record<string, number> = {};
  let compressedCourses = 0;

  try {
    const courses = await db
      .select({
        id: schema.courses.id,
        title: schema.courses.title,
        createdAt: schema.courses.createdAt,
        startTime: schema.courses.startTime,
        endTime: schema.courses.endTime,
        startHour: schema.courses.startHour,
        endHour: schema.courses.endHour,
      })
      .from(schema.courses)
      .orderBy(asc(schema.courses.id));

    const modules = await db
      .select({
        id: schema.courseModules.id,
        courseId: schema.courseModules.courseId,
        type: schema.courseModules.type,
        order: schema.courseModules.order,
        status: schema.courseModules.status,
        liveStartedAt: schema.courseModules.liveStartedAt,
        liveEndedAt: schema.courseModules.liveEndedAt,
      })
      .from(schema.courseModules)
      .orderBy(asc(schema.courseModules.order), asc(schema.courseModules.id));

    const byCourse = new Map<number, typeof modules>();
    for (const courseModule of modules) {
      if (SLOT_TYPES.has(courseModule.type)) continue;
      const list = byCourse.get(courseModule.courseId) ?? [];
      list.push(courseModule);
      byCourse.set(courseModule.courseId, list);
    }

    console.log(
      `${courses.length} course(s), ${modules.length} module(s) in total.` +
        (isDryRun ? ' DRY RUN, nothing will be written.' : ''),
    );

    for (const course of courses) {
      const classes = byCourse.get(course.id) ?? [];

      const startHour = course.startHour ?? DEFAULT_START_HOUR;
      const endHour = course.endHour ?? DEFAULT_END_HOUR;
      const startTime = course.startTime ?? startOfDay(course.createdAt);

      const weeklySpan = Math.max(classes.length - 1, 0) * WEEK_DAYS;
      const endTime =
        course.endTime ??
        new Date(
          Math.max(
            addMonths(startTime, DEFAULT_RUN_MONTHS).getTime(),
            addDays(startTime, weeklySpan).getTime(),
          ),
        );

      const availableDays = Math.max(
        Math.floor(
          (startOfDay(endTime).getTime() - startOfDay(startTime).getTime()) /
            DAY_MS,
        ),
        0,
      );
      let spacing = WEEK_DAYS;
      if (classes.length > 1 && weeklySpan > availableDays) {
        spacing = Math.max(
          Math.floor(availableDays / (classes.length - 1)),
          MIN_SPACING_DAYS,
        );
        compressedCourses += 1;
        console.log(
          `  course #${course.id}: ${classes.length} classes will not fit weekly in ${availableDays} day(s), spacing them ${spacing} day(s) apart`,
        );
      }

      const lastClassDay = addDays(
        startTime,
        Math.max(classes.length - 1, 0) * spacing,
      );
      const resolvedEndTime =
        classes.length > 0 && startOfDay(lastClassDay) > startOfDay(endTime)
          ? atHour(lastClassDay, endHour)
          : endTime;

      const courseChanges: Record<string, unknown> = {};
      if (course.startHour === null) courseChanges.startHour = startHour;
      if (course.endHour === null) courseChanges.endHour = endHour;
      if (course.startTime === null) courseChanges.startTime = startTime;
      if (
        course.endTime === null ||
        resolvedEndTime.getTime() !== endTime.getTime()
      ) {
        courseChanges.endTime = resolvedEndTime;
        if (course.endTime !== null) {
          console.log(
            `  course #${course.id}: end date extended to ${resolvedEndTime.toDateString()} so its ${classes.length} classes fit one per ${spacing} day(s)`,
          );
        }
      }

      if (Object.keys(courseChanges).length > 0) {
        console.log(
          `  course #${course.id} "${course.title}": ${Object.keys(courseChanges).join(', ')}`,
        );
        if (!isDryRun) {
          await db
            .update(schema.courses)
            .set(courseChanges)
            .where(eq(schema.courses.id, course.id));
        }
        coursesUpdated += 1;
      }

      if (classes.length === 0) continue;

      const duration = hourSpanMs(startHour, endHour);

      const windows = classes.map((courseModule, index) => {
        const day = addDays(startTime, index * spacing);
        const liveStartedAt =
          courseModule.liveStartedAt ?? atHour(day, startHour);
        const liveEndedAt =
          courseModule.liveEndedAt ??
          (courseModule.liveStartedAt
            ? new Date(courseModule.liveStartedAt.getTime() + duration)
            : atHour(day, endHour));
        return { liveStartedAt, liveEndedAt };
      });

      const order = windows
        .map((window, index) => ({ index, at: window.liveStartedAt.getTime() }))
        .sort((a, b) => a.at - b.at)
        .map((entry) => entry.index);

      const derived = deriveStatuses(
        order.map((index) => windows[index]),
        now,
      );
      const statuses: DerivedStatus[] = [];
      order.forEach((moduleIndex, position) => {
        statuses[moduleIndex] = derived[position];
      });

      for (const [index, courseModule] of classes.entries()) {
        const { liveStartedAt, liveEndedAt } = windows[index];

        const moduleChanges: Record<string, unknown> = {};
        if (courseModule.liveStartedAt === null)
          moduleChanges.liveStartedAt = liveStartedAt;
        if (courseModule.liveEndedAt === null)
          moduleChanges.liveEndedAt = liveEndedAt;

        const status = statuses[index];
        if (
          !PRESERVED_STATUSES.has(courseModule.status) &&
          courseModule.status !== status
        ) {
          moduleChanges.status = status;
          statusesUpdated += 1;
          statusTally[`${courseModule.status} -> ${status}`] =
            (statusTally[`${courseModule.status} -> ${status}`] ?? 0) + 1;
        }

        if (Object.keys(moduleChanges).length === 0) continue;

        if (!isDryRun) {
          await db
            .update(schema.courseModules)
            .set(moduleChanges)
            .where(eq(schema.courseModules.id, courseModule.id));
        }
        modulesUpdated += 1;
      }
    }

    console.log(
      `\n${isDryRun ? 'Would update' : 'Updated'} ${coursesUpdated} course(s) and ${modulesUpdated} module(s), ${statusesUpdated} of them changing status.` +
        (compressedCourses > 0
          ? ` ${compressedCourses} course(s) needed compressed spacing.`
          : ''),
    );
    for (const [transition, tally] of Object.entries(statusTally).sort()) {
      console.log(`  ${transition}: ${tally}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Backfill failed:', error);
  process.exit(1);
});
