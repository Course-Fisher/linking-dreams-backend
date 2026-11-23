import { describe, expect, test } from 'bun:test';

import { isJoinWindowOpen } from '../../../src/modules/live-classes/course-modules/course-modules.service';

const start = new Date('2026-11-26T14:00:00Z');
const end = new Date('2026-11-26T15:10:00Z');
const upcoming = { status: 'upcoming', liveStartedAt: start, liveEndedAt: end };
const at = (iso: string) => new Date(iso);

describe('isJoinWindowOpen', () => {
  test('is closed before the scheduled start', () => {
    expect(isJoinWindowOpen(upcoming, at('2026-11-26T13:59:59Z'))).toBe(false);
  });

  test('opens at the scheduled start without the teacher pressing start', () => {
    expect(isJoinWindowOpen(upcoming, at('2026-11-26T14:00:00Z'))).toBe(true);
    expect(isJoinWindowOpen(upcoming, at('2026-11-26T14:30:00Z'))).toBe(true);
  });

  test('closes at the scheduled end', () => {
    expect(isJoinWindowOpen(upcoming, at('2026-11-26T15:10:00Z'))).toBe(false);
  });

  test('a class the teacher already started is open early', () => {
    expect(
      isJoinWindowOpen(
        { ...upcoming, status: 'live' },
        at('2026-11-26T13:00:00Z'),
      ),
    ).toBe(true);
  });

  test('cancelled and completed classes are never open', () => {
    const now = at('2026-11-26T14:30:00Z');

    expect(isJoinWindowOpen({ ...upcoming, status: 'cancelled' }, now)).toBe(
      false,
    );
    expect(isJoinWindowOpen({ ...upcoming, status: 'completed' }, now)).toBe(
      false,
    );
  });

  test('a class without a schedule stays closed until it is started', () => {
    const unscheduled = {
      status: 'upcoming',
      liveStartedAt: null,
      liveEndedAt: null,
    };

    expect(isJoinWindowOpen(unscheduled, at('2026-11-26T14:30:00Z'))).toBe(
      false,
    );
  });

  test('a class with a start but no end stays open after the start', () => {
    expect(
      isJoinWindowOpen(
        { ...upcoming, liveEndedAt: null },
        at('2026-11-27T00:00:00Z'),
      ),
    ).toBe(true);
  });
});
