import { describe, expect, test } from 'bun:test';

import { appDateOnly, startOfAppDay } from '../../src/common/utils/app-time';

describe('app time (Asia/Kathmandu)', () => {
  test('date-only values map to Nepal day edges', () => {
    expect(appDateOnly('2026-11-17', 'start').toISOString()).toBe(
      '2026-11-16T18:15:00.000Z',
    );
    expect(appDateOnly('2026-11-17', 'end').toISOString()).toBe(
      '2026-11-17T18:14:59.999Z',
    );
  });

  test('early morning in Nepal still belongs to that Nepal day', () => {
    const earlyMorning = new Date('2026-11-17T02:00:00+05:45');
    expect(startOfAppDay(earlyMorning).toISOString()).toBe(
      '2026-11-16T18:15:00.000Z',
    );
  });
});
