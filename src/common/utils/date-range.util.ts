import { appDateOnly, isDateOnly } from './app-time';

export function parseRangeStart(value?: string): Date | null {
  if (!value) return null;
  return isDateOnly(value) ? appDateOnly(value, 'start') : new Date(value);
}

export function parseRangeEnd(value?: string): Date | null {
  if (!value) return null;
  return isDateOnly(value) ? appDateOnly(value, 'end') : new Date(value);
}
