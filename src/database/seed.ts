import { randomUUID } from 'node:crypto';

import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../common/database/schema';
import {
  BANNERS,
  CATEGORIES,
  COURSES,
  CourseSeed,
  INSTRUCTORS,
  STUDENTS,
} from './seed-data';
import {
  buildCredentialAccount,
  computePricePaid,
  pickEnrollmentStatus,
} from './seed-helpers';

export type Database = NodePgDatabase<typeof schema>;

const ADMIN_EMAIL = 'linkingdreamsadmin@gmail.com';
const ADMIN_PASSWORD = 'SuperAdmin@123';
const SHARED_PASSWORD = 'Password123!';

const PLATFORM_ORG_SLUG = 'platform';
const PLATFORM_ORG_NAME = 'Platform';

const ENROLLMENT_PLAN: { studentIndex: number; courseIndices: number[] }[] = [
  { studentIndex: 0, courseIndices: [0, 1, 2] },
  { studentIndex: 1, courseIndices: [1, 2, 3] },
  { studentIndex: 2, courseIndices: [2, 3, 4] },
  { studentIndex: 3, courseIndices: [0, 4, 5] },
  { studentIndex: 4, courseIndices: [1, 3, 5] },
];

const WISHLIST_PLAN: { studentIndex: number; courseIndex: number }[] = [
  { studentIndex: 0, courseIndex: 5 },
  { studentIndex: 1, courseIndex: 0 },
  { studentIndex: 2, courseIndex: 1 },
  { studentIndex: 3, courseIndex: 2 },
  { studentIndex: 4, courseIndex: 0 },
];

const REVIEW_RATINGS = [4, 5, 3, 5, 4];

export interface SeededAccount {
  id: string;
  email: string;
  password: string;
  role: 'admin' | 'instructor' | 'student';
}

const TABLES_TO_TRUNCATE = [
  'lesson_progress',
  'reviews',
  'wishlists',
  'notifications',
  'transactions',
  'enrollments',
  'course_resources',
  'announcements',
  'lessons',
  'sections',
  'courses',
  'categories',
  'banners',
  'instructor_documents',
  'instructor_profiles',
  'invitation',
  'organization_role',
  'member',
  'organization',
  'session',
  'account',
  'verification',
  'user',
];

async function truncateAll(db: Database): Promise<void> {
  console.warn(
    `Truncating ${TABLES_TO_TRUNCATE.length} tables, this deletes ALL data in the connected database.`,
  );
  const tableList = TABLES_TO_TRUNCATE.map((table) => `"${table}"`).join(', ');
  await db.execute(
    sql.raw(`TRUNCATE TABLE ${tableList} RESTART IDENTITY CASCADE`),
  );
}

async function seedAdmin(db: Database): Promise<SeededAccount> {
  const userId = randomUUID();
  const now = new Date();
  await db.insert(schema.user).values({
    id: userId,
    name: 'Linking Dreams Admin',
    email: ADMIN_EMAIL,
    emailVerified: true,
    role: 'admin',
    createdAt: now,
    updatedAt: now,
  });
  const account = await buildCredentialAccount(userId, ADMIN_PASSWORD);
  await db.insert(schema.account).values(account);

  const organizationId = randomUUID();
  await db.insert(schema.organization).values({
    id: organizationId,
    name: PLATFORM_ORG_NAME,
    slug: PLATFORM_ORG_SLUG,
    kind: 'platform',
    createdAt: now,
  });
  await db.insert(schema.member).values({
    id: randomUUID(),
    organizationId,
    userId,
    role: 'owner',
    createdAt: now,
  });

  return {
    id: userId,
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    role: 'admin',
  };
}

async function seedInstructors(db: Database): Promise<SeededAccount[]> {
  const created: SeededAccount[] = [];

  for (const instructor of INSTRUCTORS) {
    const userId = randomUUID();
    const now = new Date();

    await db.insert(schema.user).values({
      id: userId,
      name: instructor.name,
      email: instructor.email,
      emailVerified: true,
      role: 'user',
      accountType: 'instructor',
      createdAt: now,
      updatedAt: now,
    });
    const account = await buildCredentialAccount(userId, SHARED_PASSWORD);
    await db.insert(schema.account).values(account);

    const organizationId = randomUUID();
    await db.insert(schema.organization).values({
      id: organizationId,
      name: `${instructor.name}'s Academy`,
      slug: `org-${userId.slice(0, 8)}`,
      kind: 'instructor',
      createdAt: now,
    });

    await db.insert(schema.member).values({
      id: randomUUID(),
      organizationId,
      userId,
      role: 'owner',
      createdAt: now,
    });

    await db.insert(schema.instructorProfiles).values({
      userId,
      organizationId,
      bio: `${instructor.name} is an experienced instructor sharing practical, project-based courses.`,
      qualifications:
        'MSc in a related field, 8+ years of industry experience.',
      expertiseAreas: 'Curriculum design, mentoring, project-based learning',
      yearsOfExperience: 8,
      verificationStatus: 'verified',
      verifiedAt: now,
    });

    created.push({
      id: userId,
      email: instructor.email,
      password: SHARED_PASSWORD,
      role: 'instructor',
    });
  }

  return created;
}

async function seedStudents(db: Database): Promise<SeededAccount[]> {
  const created: SeededAccount[] = [];

  for (const student of STUDENTS) {
    const userId = randomUUID();
    const now = new Date();

    await db.insert(schema.user).values({
      id: userId,
      name: student.name,
      email: student.email,
      emailVerified: true,
      role: 'user',
      createdAt: now,
      updatedAt: now,
    });
    const account = await buildCredentialAccount(userId, SHARED_PASSWORD);
    await db.insert(schema.account).values(account);

    created.push({
      id: userId,
      email: student.email,
      password: SHARED_PASSWORD,
      role: 'student',
    });
  }

  return created;
}

async function seedCategories(db: Database): Promise<Map<string, number>> {
  const categoryIdBySlug = new Map<string, number>();

  for (const category of CATEGORIES) {
    const [row] = await db
      .insert(schema.categories)
      .values({
        slug: category.slug,
        title: category.title,
        description: category.description,
      })
      .returning({ id: schema.categories.id });
    categoryIdBySlug.set(category.slug, row.id);
  }

  return categoryIdBySlug;
}

interface SeededCourses {
  courseIdBySlug: Map<string, number>;
  courseSeedBySlug: Map<string, CourseSeed>;
  firstLessonIdByCourseSlug: Map<string, number>;
}

async function seedCourses(
  db: Database,
  categoryIdBySlug: Map<string, number>,
  instructorIdByEmail: Map<string, string>,
): Promise<SeededCourses> {
  const courseIdBySlug = new Map<string, number>();
  const courseSeedBySlug = new Map<string, CourseSeed>();
  const firstLessonIdByCourseSlug = new Map<string, number>();

  for (const course of COURSES) {
    const teacherId = instructorIdByEmail.get(course.instructorEmail);
    if (!teacherId) {
      throw new Error(
        `No seeded instructor found for ${course.instructorEmail}`,
      );
    }
    const categoryId = categoryIdBySlug.get(course.categorySlug);
    if (!categoryId) {
      throw new Error(`No seeded category found for ${course.categorySlug}`);
    }

    const [courseRow] = await db
      .insert(schema.courses)
      .values({
        slug: course.slug,
        title: course.title,
        description: course.description,
        isFree: course.isFree,
        isPublished: true,
        price: course.price,
        discountedPrice: course.discountedPrice,
        categoryId,
        level: course.level,
        teacherId,
      })
      .returning({ id: schema.courses.id });

    courseIdBySlug.set(course.slug, courseRow.id);
    courseSeedBySlug.set(course.slug, course);

    let isFirstLessonOfCourse = true;

    for (const [sectionOrder, section] of course.sections.entries()) {
      const [sectionRow] = await db
        .insert(schema.sections)
        .values({
          courseId: courseRow.id,
          slug: section.slug,
          title: section.title,
          order: sectionOrder,
          isFree: sectionOrder === 0,
          isPublished: true,
        })
        .returning({ id: schema.sections.id });

      for (const [lessonOrder, lesson] of section.lessons.entries()) {
        const [lessonRow] = await db
          .insert(schema.lessons)
          .values({
            sectionId: sectionRow.id,
            slug: lesson.slug,
            title: lesson.title,
            type: lesson.type,
            videoUrl: lesson.videoUrl,
            videoDuration: lesson.videoDuration,
            content: lesson.content,
            order: lessonOrder,
            isFreePreview: lesson.isFreePreview,
            isPublished: true,
          })
          .returning({ id: schema.lessons.id });

        if (isFirstLessonOfCourse) {
          firstLessonIdByCourseSlug.set(course.slug, lessonRow.id);
          isFirstLessonOfCourse = false;
        }
      }
    }

    for (const [resourceOrder, resource] of course.resources.entries()) {
      await db.insert(schema.courseResources).values({
        courseId: courseRow.id,
        title: resource.title,
        url: resource.url,
        description: resource.description,
        order: resourceOrder,
        isFree: resourceOrder === 0,
      });
    }

    for (const announcement of course.announcements) {
      await db.insert(schema.announcements).values({
        courseId: courseRow.id,
        title: announcement.title,
        content: announcement.content,
        isPublished: true,
        publishedAt: new Date(),
      });
    }
  }

  return { courseIdBySlug, courseSeedBySlug, firstLessonIdByCourseSlug };
}

async function seedBanners(db: Database): Promise<void> {
  for (const banner of BANNERS) {
    await db.insert(schema.banners).values(banner);
  }
}

async function seedEnrollmentsAndRelatedData(
  db: Database,
  students: SeededAccount[],
  courseIdBySlug: Map<string, number>,
  courseSeedBySlug: Map<string, CourseSeed>,
  firstLessonIdByCourseSlug: Map<string, number>,
): Promise<void> {
  const courseSlugs = COURSES.map((course) => course.slug);

  for (const plan of ENROLLMENT_PLAN) {
    const student = students[plan.studentIndex];

    for (const [position, courseIndex] of plan.courseIndices.entries()) {
      const courseSlug = courseSlugs[courseIndex];
      const courseId = courseIdBySlug.get(courseSlug);
      const courseSeed = courseSeedBySlug.get(courseSlug);
      if (!courseId || !courseSeed) {
        throw new Error(`No seeded course found for index ${courseIndex}`);
      }

      const status = pickEnrollmentStatus(plan.studentIndex, courseIndex);
      const pricePaid = computePricePaid(courseSeed);

      await db.insert(schema.enrollments).values({
        studentId: student.id,
        courseId,
        status,
        pricePaid,
        completedAt: status === 'completed' ? new Date() : null,
      });

      const firstLessonId = firstLessonIdByCourseSlug.get(courseSlug);
      if (firstLessonId) {
        await db.insert(schema.lessonProgress).values({
          studentId: student.id,
          lessonId: firstLessonId,
          isCompleted: status === 'completed',
          watchedSeconds: status === 'completed' ? 600 : 300,
          lastWatchedAt: new Date(),
          completedAt: status === 'completed' ? new Date() : null,
        });
      }

      if (position === 0) {
        await db.insert(schema.reviews).values({
          studentId: student.id,
          courseId,
          rating: REVIEW_RATINGS[plan.studentIndex],
          comment: `Really enjoyed "${courseSeed.title}", clear explanations and useful projects.`,
          isPublished: true,
        });

        await db.insert(schema.notifications).values({
          userId: student.id,
          type: 'review',
          relatedId: courseId,
          message: `Thanks for reviewing "${courseSeed.title}"!`,
        });
      }

      if (pricePaid !== '0') {
        await db.insert(schema.transactions).values({
          studentId: student.id,
          courseId,
          amount: pricePaid,
          status:
            (plan.studentIndex + courseIndex) % 2 === 0
              ? 'completed'
              : 'pending',
          remarks: 'Manual bank transfer payment proof.',
        });
      }

      await db.insert(schema.notifications).values({
        userId: student.id,
        type: 'enrollment',
        relatedId: courseId,
        message: `You're enrolled in "${courseSeed.title}".`,
      });
    }
  }

  for (const plan of WISHLIST_PLAN) {
    const student = students[plan.studentIndex];
    const courseSlug = courseSlugs[plan.courseIndex];
    const courseId = courseIdBySlug.get(courseSlug);
    if (!courseId) {
      throw new Error(`No seeded course found for index ${plan.courseIndex}`);
    }
    await db.insert(schema.wishlists).values({
      userId: student.id,
      courseId,
    });
  }
}

async function seedWelcomeNotifications(
  db: Database,
  users: SeededAccount[],
): Promise<void> {
  for (const seededUser of users) {
    await db.insert(schema.notifications).values({
      userId: seededUser.id,
      type: 'welcome',
      message:
        'Welcome to Linking Dreams! Start exploring courses to get going.',
    });
  }
}

function printSummary(accounts: SeededAccount[]): void {
  console.log('\nSeed complete. Seeded accounts:\n');
  console.table(
    accounts.map(({ email, password, role }) => ({ email, password, role })),
  );
  console.log(
    `\nAdmin is a member (owner) of the platform org. Log in as ${ADMIN_EMAIL} to get a session with an active organization.\n`,
  );
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    await truncateAll(db);

    const admin = await seedAdmin(db);
    const instructors = await seedInstructors(db);
    const students = await seedStudents(db);

    const instructorIdByEmail = new Map(
      instructors.map((instructor) => [instructor.email, instructor.id]),
    );

    const categoryIdBySlug = await seedCategories(db);
    const { courseIdBySlug, courseSeedBySlug, firstLessonIdByCourseSlug } =
      await seedCourses(db, categoryIdBySlug, instructorIdByEmail);
    await seedBanners(db);

    await seedEnrollmentsAndRelatedData(
      db,
      students,
      courseIdBySlug,
      courseSeedBySlug,
      firstLessonIdByCourseSlug,
    );

    await seedWelcomeNotifications(db, [admin, ...instructors, ...students]);

    printSummary([admin, ...instructors, ...students]);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
