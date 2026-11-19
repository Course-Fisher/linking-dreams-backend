import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { schema } from '@db/schema';
import { AdminEnrollmentsController } from '@modules/commerce/enrollments/admin-enrollments.controller';
import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { CoursesService } from '@modules/courses/courses.service';
import { AdminDashboardController } from '@modules/platform/admin-analytics/admin-dashboard.controller';
import { CouponsService } from '@modules/commerce/coupons/coupons.service';
import { PaymentsService } from '@modules/commerce/payments/payments.service';
import { TransactionsService } from '@modules/commerce/transactions/transactions.service';
import { ReviewsService } from '@modules/courses/reviews/reviews.service';
import { ResourcesService } from '@modules/courses/resources/resources.service';
import { ModuleProgressService } from '@modules/live-classes/module-progress/module-progress.service';
import { AdminService } from '@modules/platform/admin-analytics/admin.service';
import { InstructorPublicProfileService } from '@modules/users/instructor-profiles/instructor-public-profile.service';
import { StudentsService } from '@modules/users/students/students.service';
import { StorageService } from '@storage/storage.service';
import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { createTestApp, SESSION_HEADER, type TestApp } from '../../helpers/app';
import { createTestDatabase } from '../../helpers/database';
import { createFactories } from '../../helpers/factories';
import { TestMemberPermissionGuard } from '../../helpers/member-permission.guard';
import { adminSession } from '../../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
let api: TestApp;

const ORG = 'org-platform';

interface Listing {
  data: { title?: string; course?: { title: string } }[];
}

async function list(path: string, session: ReturnType<typeof adminSession>) {
  const { status, body } = await api.request(path, { session });
  return { status, data: (body as Listing | undefined)?.data ?? [] };
}

const titles = (rows: Listing['data']) =>
  rows.map((row) => row.title ?? row.course?.title ?? '').sort();
const unused = { useValue: {} };

beforeAll(async () => {
  const authorization = new AuthorizationService(handle.db);
  const memberScope = new MemberScopeService(handle.db);

  api = await createTestApp(handle.db, {
    controllers: [AdminDashboardController, AdminEnrollmentsController],
    providers: [
      { provide: APP_GUARD, useClass: TestMemberPermissionGuard },
      { provide: AuthorizationService, useValue: authorization },
      {
        provide: InstructorContextService,
        useValue: new InstructorContextService(authorization),
      },
      { provide: MemberScopeService, useValue: memberScope },
      {
        provide: CourseOwnershipService,
        useValue: new CourseOwnershipService(
          handle.db,
          authorization,
          new InstructorContextService(authorization),
        ),
      },
      {
        provide: StudentCourseAccessService,
        useValue: new StudentCourseAccessService(handle.db),
      },
      { provide: EventEmitter2, useValue: { emit: () => true } },
      { provide: ConfigService, useValue: { get: () => undefined } },
      ...[
        AdminService,
        TransactionsService,
        StudentsService,
        ReviewsService,
        InstructorPublicProfileService,
        ResourcesService,
        StorageService,
        PaymentsService,
        CouponsService,
        ModuleProgressService,
      ].map((provide) => ({ provide, ...unused })),
      CoursesService,
      EnrollmentsService,
    ],
  });
});

afterAll(async () => {
  await api.close();
  await handle.close();
});

async function seed() {
  await handle.db
    .insert(schema.organization)
    .values({ id: ORG, name: 'Platform', slug: 'platform', kind: 'platform' });

  const [catA, catB] = await handle.db
    .insert(schema.categories)
    .values([
      { slug: 'cat-a', title: 'Finland' },
      { slug: 'cat-b', title: 'Test Prep' },
    ])
    .returning();
  const [t1, t2, t3] = [
    await factories.user({ name: 'Teacher One' }),
    await factories.user({ name: 'Teacher Two' }),
    await factories.user({ name: 'Teacher Three' }),
  ];

  const visibleOne = await factories.course(t1.id, {
    title: 'Visible One',
    categoryId: catA.id,
  });
  const visibleTwo = await factories.course(t2.id, {
    title: 'Visible Two',
    categoryId: catA.id,
  });
  const otherCategory = await factories.course(t1.id, {
    title: 'Other Category',
    categoryId: catB.id,
  });
  const otherTeacher = await factories.course(t3.id, {
    title: 'Other Teacher',
    categoryId: catA.id,
  });

  const students = [];
  let crn = 1;
  for (const course of [visibleOne, visibleTwo, otherCategory, otherTeacher]) {
    const student = await factories.user({
      name: `Student of ${course.title}`,
    });
    students.push(student);
    await handle.db.insert(schema.enrollments).values({
      studentId: student.id,
      courseId: course.id,
      accessType: 'full',
      pricePaid: '100',
      status: 'active',
      crn: crn++,
    });
  }

  return { catA, t1, t2, visibleOne, visibleTwo, otherCategory, otherTeacher };
}

async function makeRole(
  role: string,
  permission: Record<string, string[]>,
  scope: Partial<typeof schema.roleScope.$inferInsert>[] = [],
) {
  await handle.db.insert(schema.organizationRole).values({
    id: `role-${role}`,
    organizationId: ORG,
    role,
    permission: JSON.stringify(permission),
  });
  if (scope.length > 0) {
    await handle.db.insert(schema.roleScope).values(
      scope.map((row, index) => ({
        id: `scope-${role}-${index}`,
        organizationId: ORG,
        role,
        scopeType: 'category',
        ...row,
      })),
    );
  }
}

async function login(role: string) {
  const user = await factories.user({ name: `Member ${role}` });
  await handle.db.insert(schema.member).values({
    id: `member-${user.id}`,
    organizationId: ORG,
    userId: user.id,
    role,
  });
  return adminSession(user.id);
}

const CLASS_MANAGER_PERMISSIONS = {
  courses: ['read'],
  enrollments: ['read'],
  settings: ['read', 'update'],
  students: ['read'],
};

beforeEach(() => handle.reset());

describe('class manager (read access, scoped to a category and two instructors)', () => {
  async function setup() {
    const world = await seed();
    await makeRole('class_manager', CLASS_MANAGER_PERMISSIONS, [
      { scopeType: 'category', categoryId: world.catA.id },
      { scopeType: 'instructor', instructorId: world.t1.id },
      { scopeType: 'instructor', instructorId: world.t2.id },
    ]);
    return { world, session: await login('class_manager') };
  }

  test('sees the courses in scope instead of an empty list', async () => {
    const { session } = await setup();

    const { status, data } = await list('/admin/dashboard/courses', session);

    expect(status).toBe(200);
    expect(titles(data)).toEqual(['Visible One', 'Visible Two']);
  });

  test('sees enrollments only for courses in scope', async () => {
    const { session } = await setup();

    const { status, data } = await list(
      '/admin/dashboard/enrollments',
      session,
    );

    expect(status).toBe(200);
    expect(titles(data)).toEqual(['Visible One', 'Visible Two']);
  });

  test('cannot open a course outside the scope', async () => {
    const { world, session } = await setup();

    const hidden = await api.request(
      `/admin/dashboard/courses/${world.otherCategory.id}`,
      { session },
    );
    const visible = await api.request(
      `/admin/dashboard/courses/${world.visibleOne.id}`,
      { session },
    );

    expect(hidden.status).toBe(403);
    expect(visible.status).toBe(200);
  });

  test('cannot filter enrollments into a course outside the scope', async () => {
    const { world, session } = await setup();

    const filtered = await list(
      `/admin/dashboard/enrollments?courseId=${world.otherTeacher.id}`,
      session,
    );

    expect(filtered.status).toBe(200);
    expect(filtered.data).toEqual([]);
  });

  test('exports only the enrollments in scope', async () => {
    const { session } = await setup();

    const response = await fetch(`${api.url}/admin/enrollments/export`, {
      headers: { [SESSION_HEADER]: JSON.stringify(session) },
    });
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(csv).toContain('Visible One');
    expect(csv).toContain('Visible Two');
    expect(csv).not.toContain('Other Category');
    expect(csv).not.toContain('Other Teacher');
  });

  test('is refused areas the role has no permission for', async () => {
    const { session } = await setup();

    const transactions = await api.request('/admin/dashboard/transactions', {
      session,
    });
    const overview = await api.request('/admin/dashboard/overview', {
      session,
    });

    expect(transactions.status).toBe(403);
    expect(overview.status).toBe(403);
  });
});

describe('role edge cases', () => {
  test('a role without scope rows sees every course and enrollment', async () => {
    await seed();
    await makeRole('support', CLASS_MANAGER_PERMISSIONS);
    const session = await login('support');

    const courses = await list('/admin/dashboard/courses', session);
    const enrollments = await list('/admin/dashboard/enrollments', session);

    expect(courses.data).toHaveLength(4);
    expect(enrollments.data).toHaveLength(4);
  });

  test('a scope whose category was deleted shows nothing rather than everything', async () => {
    await seed();
    await makeRole('stale_manager', CLASS_MANAGER_PERMISSIONS, [
      { scopeType: 'category', categoryId: null },
    ]);
    const session = await login('stale_manager');

    const courses = await list('/admin/dashboard/courses', session);

    expect(courses.status).toBe(200);
    expect(courses.data).toEqual([]);
  });

  test('a role without enrollments access cannot list enrollments', async () => {
    await seed();
    await makeRole('courses_only', { courses: ['read'] });
    const session = await login('courses_only');

    const enrollments = await api.request('/admin/dashboard/enrollments', {
      session,
    });
    const courses = await api.request('/admin/dashboard/courses', { session });

    expect(enrollments.status).toBe(403);
    expect(courses.status).toBe(200);
  });

  test('a user who is not a platform member is refused', async () => {
    await seed();
    const outsider = await factories.user();

    const response = await api.request('/admin/dashboard/courses', {
      session: adminSession(outsider.id),
    });

    expect(response.status).toBe(403);
  });
});
