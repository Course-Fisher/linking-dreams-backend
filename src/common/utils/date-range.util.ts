const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const NEPAL_OFFSET = '+05:45';

export function parseRangeStart(value?: string): Date | null {
  if (!value) return null;
  return DATE_ONLY.test(value)
    ? new Date(`${value}T00:00:00.000${NEPAL_OFFSET}`)
    : new Date(value);
}

export function parseRangeEnd(value?: string): Date | null {
  if (!value) return null;
  return DATE_ONLY.test(value)
    ? new Date(`${value}T23:59:59.999${NEPAL_OFFSET}`)
    : new Date(value);
}
