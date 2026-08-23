process.env.TZ = 'Asia/Kathmandu';

import { Logger } from '@nestjs/common';
import { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { ClassRemindersService } from './class-reminders.service';

const NOW = new Date('2026-08-20T08:00:00.000Z');

const IN_T60_WINDOW = new Date('2026-08-20T08:50:00.000Z');

interface ModuleRow {
  moduleId: number;
  moduleTitle: string;
  courseId: number;
  courseTitle: string;
  liveStartedAt: Date | null;
}

const dialect = new PgDialect();

function moduleRow(overrides: Partial<ModuleRow> = {}): ModuleRow {
  return {
    moduleId: 7,
    moduleTitle: 'Recursion, part 2',
    courseId: 42,
    courseTitle: 'Algorithms',
    liveStartedAt: IN_T60_WINDOW,
    ...overrides,
  };
}

function makeDatabase(resultsPerCall: ModuleRow[][]) {
  const whereConditions: SQL[] = [];
  const inserted: Record<string, unknown>[] = [];
  const queue = [...resultsPerCall];

  const values = jest.fn((row: Record<string, unknown>) => {
    inserted.push(row);
    return Promise.resolve([]);
  });

  const database = {
    select: jest.fn(() => ({
      from: jest.fn(() => ({
        innerJoin: jest.fn(() => ({
          where: jest.fn((condition: SQL) => {
            whereConditions.push(condition);
            return Promise.resolve(queue.shift() ?? []);
          }),
        })),
      })),
    })),
    insert: jest.fn(() => ({ values })),
  };

  return { database, whereConditions, inserted, values };
}

function uniqueViolation() {
  return Object.assign(new Error('duplicate key'), { code: '23505' });
}

function build(
  resultsPerCall: ModuleRow[][],
  studentIds: string[] = ['student-1', 'student-2'],
) {
  const { database, whereConditions, inserted, values } =
    makeDatabase(resultsPerCall);
  const eventEmitter = { emit: jest.fn() };
  const studentAccess = {
    getModuleAudienceStudentIds: jest.fn().mockResolvedValue(studentIds),
  };

  const service = new ClassRemindersService(
    database as never,
    eventEmitter as never,
    studentAccess as never,
  );

  return {
    service,
    database,
    eventEmitter,
    studentAccess,
    whereConditions,
    inserted,
    values,
  };
}

interface ReminderPayload {
  moduleId: number;
  moduleTitle: string;
  courseId: number;
  courseTitle: string;
  startTime: string;
  kind: 't_minus_60' | 'start';
  studentIds: string[];
}

function emittedReminders(eventEmitter: {
  emit: jest.Mock;
}): ReminderPayload[] {
  const calls = eventEmitter.emit.mock.calls as [string, ReminderPayload][];
  return calls
    .filter(([event]) => event === 'class.reminder')
    .map(([, payload]) => payload);
}

describe('ClassRemindersService', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    logError.mockRestore();
  });

  describe('window selection', () => {
    it('asks for the T-60 bucket 45-60 minutes ahead and the start bucket in the 15 minutes just past', async () => {
      const { service, whereConditions } = build([[], []]);

      await service.sendDueReminders();

      expect(whereConditions).toHaveLength(2);

      const [tMinus60, start] = whereConditions.map((c) =>
        dialect.sqlToQuery(c),
      );

      expect(tMinus60.params.slice(-2)).toEqual([
        '2026-08-20T08:45:00.000Z',
        '2026-08-20T09:00:00.000Z',
      ]);
      expect(start.params.slice(-2)).toEqual([
        '2026-08-20T07:45:00.000Z',
        '2026-08-20T08:00:00.000Z',
      ]);
    });

    it('only considers published, regular, non-cancelled classes', async () => {
      const { service, whereConditions } = build([[], []]);

      await service.sendDueReminders();

      const { sql, params } = dialect.sqlToQuery(whereConditions[0]);

      expect(sql).toContain('"course_modules"."type" = ');
      expect(sql).toContain('"course_modules"."is_published" = ');
      expect(sql).toContain('"course_modules"."status" not in ');
      expect(sql).toContain('"course_modules"."live_started_at" >= ');
      expect(sql).toContain('"course_modules"."live_started_at" <= ');
      expect(params).toEqual([
        'regular',
        true,
        'cancelled',
        'completed',
        '2026-08-20T08:45:00.000Z',
        '2026-08-20T09:00:00.000Z',
      ]);
    });
  });

  describe('notifying', () => {
    it('emits one reminder for the module, to the module audience, with the local start time', async () => {
      const { service, eventEmitter, studentAccess } = build([
        [moduleRow()],
        [],
      ]);

      await service.sendDueReminders();

      expect(studentAccess.getModuleAudienceStudentIds).toHaveBeenCalledWith(
        7,
        42,
      );
      expect(emittedReminders(eventEmitter)).toEqual([
        {
          moduleId: 7,
          moduleTitle: 'Recursion, part 2',
          courseId: 42,
          courseTitle: 'Algorithms',
          startTime: '14:35',
          kind: 't_minus_60',
          studentIds: ['student-1', 'student-2'],
        },
      ]);
    });

    it('claims the (module, kind) slot before notifying, stamped with the class local date', async () => {
      const { service, inserted, values, eventEmitter } = build([
        [moduleRow()],
        [],
      ]);

      await service.sendDueReminders();

      expect(inserted).toEqual([
        {
          courseId: 42,
          moduleId: 7,
          classDate: '2026-08-20',
          kind: 't_minus_60',
        },
      ]);
      expect(values.mock.invocationCallOrder[0]).toBeLessThan(
        eventEmitter.emit.mock.invocationCallOrder[0],
      );
    });

    it('sends the start reminder off the same module row, keyed separately', async () => {
      const startingNow = new Date('2026-08-20T07:50:00.000Z');
      const { service, eventEmitter, inserted } = build([
        [],
        [moduleRow({ liveStartedAt: startingNow })],
      ]);

      await service.sendDueReminders();

      expect(emittedReminders(eventEmitter)).toEqual([
        expect.objectContaining({ moduleId: 7, kind: 'start' }),
      ]);
      expect(inserted).toEqual([
        expect.objectContaining({ moduleId: 7, kind: 'start' }),
      ]);
    });

    it('notifies each module of the same course independently', async () => {
      const { service, eventEmitter } = build([
        [
          moduleRow({ moduleId: 7 }),
          moduleRow({ moduleId: 8, moduleTitle: 'Recursion, part 3' }),
        ],
        [],
      ]);

      await service.sendDueReminders();

      expect(emittedReminders(eventEmitter).map((p) => p.moduleId)).toEqual([
        7, 8,
      ]);
    });
  });

  describe('idempotency', () => {
    it('does not notify when the slot was already claimed by another tick', async () => {
      const { service, eventEmitter, values } = build([[moduleRow()], []]);
      values.mockRejectedValueOnce(uniqueViolation());

      await service.sendDueReminders();

      expect(emittedReminders(eventEmitter)).toEqual([]);
      expect(logError).not.toHaveBeenCalled();
    });

    it('logs and does not notify, and does not throw, when the claim fails for any other reason', async () => {
      const { service, eventEmitter, values } = build([[moduleRow()], []]);
      values.mockRejectedValueOnce(new Error('connection reset'));

      await expect(service.sendDueReminders()).resolves.toBeUndefined();
      expect(emittedReminders(eventEmitter)).toEqual([]);
      expect(logError).toHaveBeenCalledWith(
        'Failed to claim class reminder slot',
        expect.any(Error),
      );
    });

    it('skips a module with no audience without emitting an empty push', async () => {
      const { service, eventEmitter } = build([[moduleRow()], []], []);

      await service.sendDueReminders();

      expect(emittedReminders(eventEmitter)).toEqual([]);
    });
  });
});
