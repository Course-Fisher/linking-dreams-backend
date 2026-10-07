import { describe, expect, test } from 'bun:test';

import { parseRangeEnd, parseRangeStart } from '@utils/date-range.util';

describe('parseRangeStart', () => {
  test('returns null for missing input', () => {
    expect(parseRangeStart(undefined)).toBeNull();
    expect(parseRangeStart('')).toBeNull();
  });

  test('anchors a bare date to the start of the day in Nepal time', () => {
    expect(parseRangeStart('2026-07-10')?.toISOString()).toBe(
      '2026-07-09T18:15:00.000Z',
    );
  });

  test('keeps full timestamps untouched', () => {
    expect(parseRangeStart('2026-07-10T04:00:00.000Z')?.toISOString()).toBe(
      '2026-07-10T04:00:00.000Z',
    );
  });
});

describe('parseRangeEnd', () => {
  test('returns null for missing input', () => {
    expect(parseRangeEnd(undefined)).toBeNull();
    expect(parseRangeEnd('')).toBeNull();
  });

  test('anchors a bare date to the end of the day in Nepal time', () => {
    expect(parseRangeEnd('2026-07-10')?.toISOString()).toBe(
      '2026-07-10T18:14:59.999Z',
    );
  });

  test('keeps full timestamps untouched', () => {
    expect(parseRangeEnd('2026-07-10T04:00:00.000Z')?.toISOString()).toBe(
      '2026-07-10T04:00:00.000Z',
    );
  });

  test('covers a whole local day between start and end', () => {
    const start = parseRangeStart('2026-07-10')!;
    const end = parseRangeEnd('2026-07-10')!;
    expect(end.getTime() - start.getTime()).toBe(24 * 60 * 60 * 1000 - 1);
  });
});
