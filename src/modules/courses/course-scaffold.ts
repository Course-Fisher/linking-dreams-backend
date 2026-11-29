import { appDateOnly } from '@utils/app-time';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function courseDateBoundary(
  value: string | null | undefined,
  edge: 'start' | 'end',
): string | null | undefined {
  if (!value || !DATE_ONLY.test(value)) return value;
  return appDateOnly(value, edge).toISOString();
}

export const DEFAULT_START_HOUR = '09:00:00';
export const DEFAULT_END_HOUR = '10:00:00';
export const DEFAULT_RUN_MONTHS = 3;
export const MODULE_SPACING_DAYS = 7;
export const MIN_SCAFFOLD_MODULES = 1;
export const MAX_REQUESTED_MODULES = 52;
export const DEFAULT_SECTION_TITLE = 'Introduction';
export const DEFAULT_MODULE_DESCRIPTION =
  'Introductory session. Update this with what the class will cover.';
export const DEFAULT_BUNDLE_TITLE = 'Full course';

export interface CourseScheduleInput {
  startTime?: string | Date | null;
  endTime?: string | Date | null;
  startHour?: string | null;
  endHour?: string | null;
}

export interface ResolvedCourseSchedule {
  startTime: Date;
  endTime: Date;
  startHour: string;
  endHour: string;
}

export interface PlannedModule {
  title: string;
  description: string;
  order: number;
  liveStartedAt: Date;
  liveEndedAt: Date;
}

export interface CourseScaffoldPlan {
  schedule: ResolvedCourseSchedule;
  modules: PlannedModule[];
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function normalizeHour(
  value: string | null | undefined,
  fallback: string,
): string {
  if (!value) return fallback;
  const [rawHour, rawMinute, rawSecond = '0'] = value.trim().split(':');
  const hour = Number(rawHour);
  const minute = Number(rawMinute);
  const second = Number(rawSecond);
  const inRange =
    Number.isInteger(hour) &&
    Number.isInteger(minute) &&
    Number.isInteger(second) &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59 &&
    second >= 0 &&
    second <= 59;
  return inRange ? `${pad(hour)}:${pad(minute)}:${pad(second)}` : fallback;
}

function atHour(date: Date, hour: string): Date {
  const [h = 0, m = 0, s = 0] = hour.split(':').map(Number);
  const next = new Date(date);
  next.setHours(h, m, s, 0);
  return next;
}

function hourSpanMs(startHour: string, endHour: string): number {
  const span =
    atHour(new Date(0), endHour).getTime() -
    atHour(new Date(0), startHour).getTime();
  return span > 0 ? span : HOUR_MS;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function resolveCourseSchedule(
  input: CourseScheduleInput,
  now: Date = new Date(),
): ResolvedCourseSchedule {
  const startHour = normalizeHour(input.startHour, DEFAULT_START_HOUR);
  const endHour = normalizeHour(input.endHour, DEFAULT_END_HOUR);

  const startTime =
    toDate(input.startTime) ?? atHour(startOfDay(now), startHour);
  const requestedEnd = toDate(input.endTime);
  const endTime =
    requestedEnd && requestedEnd > startTime
      ? requestedEnd
      : atHour(addMonths(startTime, DEFAULT_RUN_MONTHS), endHour);

  return { startTime, endTime, startHour, endHour };
}

export function resolveModuleCount(requested?: number | null): number {
  if (requested != null && Number.isFinite(requested)) {
    return clamp(
      Math.trunc(requested),
      MIN_SCAFFOLD_MODULES,
      MAX_REQUESTED_MODULES,
    );
  }

  return MIN_SCAFFOLD_MODULES;
}

export function planCourseScaffold(
  input: CourseScheduleInput,
  options: { moduleCount?: number | null; now?: Date } = {},
): CourseScaffoldPlan {
  const schedule = resolveCourseSchedule(input, options.now);
  const total = resolveModuleCount(options.moduleCount);

  const windowDays = Math.max(
    Math.floor(
      (startOfDay(schedule.endTime).getTime() -
        startOfDay(schedule.startTime).getTime()) /
        DAY_MS,
    ),
    0,
  );

  let spacing = MODULE_SPACING_DAYS;
  if (total > 1 && (total - 1) * MODULE_SPACING_DAYS > windowDays) {
    spacing = Math.max(Math.floor(windowDays / (total - 1)), 1);
  }

  const duration = hourSpanMs(schedule.startHour, schedule.endHour);

  const modules: PlannedModule[] = Array.from({ length: total }, (_, index) => {
    const day = addDays(schedule.startTime, index * spacing);
    const liveStartedAt = atHour(day, schedule.startHour);
    return {
      title: `Class ${index + 1}`,
      description: DEFAULT_MODULE_DESCRIPTION,
      order: index + 1,
      liveStartedAt,
      liveEndedAt: new Date(liveStartedAt.getTime() + duration),
    };
  });

  const lastEndsAt = modules[modules.length - 1]?.liveEndedAt;
  const endTime =
    lastEndsAt && startOfDay(lastEndsAt) > startOfDay(schedule.endTime)
      ? atHour(lastEndsAt, schedule.endHour)
      : schedule.endTime;

  return { schedule: { ...schedule, endTime }, modules };
}

export function resolveEffectivePrice(
  price: number | string | null | undefined,
  discountedPrice: number | string | null | undefined,
): number {
  const listPrice = Number(price ?? 0);
  const discounted = Number(discountedPrice ?? 0);
  const safeList = Number.isFinite(listPrice) ? listPrice : 0;
  const safeDiscount = Number.isFinite(discounted) ? discounted : 0;
  return safeDiscount > 0 && safeDiscount < safeList ? safeDiscount : safeList;
}
