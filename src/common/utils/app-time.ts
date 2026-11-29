import { TZDate } from '@date-fns/tz';
import { endOfDay, startOfDay } from 'date-fns';

import { APP_TIMEZONE } from '../../config/timezone';

const ZONE = APP_TIMEZONE ?? 'Asia/Kathmandu';
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function inAppZone(date: Date | string | number): TZDate {
  return new TZDate(new Date(date).getTime(), ZONE);
}

export function startOfAppDay(date: Date | string | number): Date {
  return new Date(startOfDay(inAppZone(date)).getTime());
}

export function endOfAppDay(date: Date | string | number): Date {
  return new Date(endOfDay(inAppZone(date)).getTime());
}

export function appDateOnly(value: string, edge: 'start' | 'end'): Date {
  const match = DATE_ONLY.exec(value);
  if (!match) throw new Error(`Expected YYYY-MM-DD, got ${value}`);
  const day = new TZDate(+match[1], +match[2] - 1, +match[3], ZONE);
  return edge === 'start' ? startOfAppDay(day) : endOfAppDay(day);
}

export function isDateOnly(value: string): boolean {
  return DATE_ONLY.test(value);
}
