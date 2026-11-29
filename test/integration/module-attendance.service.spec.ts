import { afterAll, beforeEach, describe, expect, test } from 'bun:test';

import { schema } from '@db/schema';
import { ModuleAttendanceService } from '@modules/live-classes/module-attendance/module-attendance.service';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';
import { instructorSession } from '../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function setup(status: 'live' | 'completed') {
  const teacher = await factories.user();
  const student = await factories.user();
  const course = await factories.course(teacher.id);
  const [courseModule] = await handle.db
    .insert(schema.courseModules)
    .values({ courseId: course.id, title: 'Class', status, isPublished: true })
    .returning();
  const service = new ModuleAttendanceService(
    handle.db,
    { assertCourseOwnership: async () => undefined } as never,
    { getModuleAudienceStudentIds: async () => [student.id] } as never,
    { resolveModuleCourseId: async () => course.id } as never,
  );
  const dto = {
    records: [{ studentId: student.id, status: 'present' as const }],
  };
  return { service, dto, moduleId: courseModule.id, teacher };
}

describe('attendance lock', () => {
  test('teacher can mark a running class', async () => {
    const { service, dto, moduleId, teacher } = await setup('live');
    const roster = await service.mark(
      moduleId,
      dto,
      instructorSession(teacher.id),
    );
    expect(roster[0].status).toBe('present');
  });

  test('teacher cannot change a completed class', async () => {
    const { service, dto, moduleId, teacher } = await setup('completed');
    await expect(
      service.mark(moduleId, dto, instructorSession(teacher.id)),
    ).rejects.toThrow('locked');
  });

  test('admin can still change a completed class', async () => {
    const { service, dto, moduleId, teacher } = await setup('completed');
    const roster = await service.mark(
      moduleId,
      dto,
      instructorSession(teacher.id),
      { allowClosed: true },
    );
    expect(roster[0].status).toBe('present');
  });
});
