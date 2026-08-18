import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';

type Database = NodePgDatabase<typeof schema>;

const INSTRUCTOR_ID =
  process.env.SEED_INSTRUCTOR_ID ?? 'jR4JL9s0r6pOC601ZEauQnsuTD85anJd';

const CATEGORY_SLUG = 'module-type-demo';
const COURSE_SLUG = 'module-types-demo-course';

const unsplash = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1200&q=80`;
const youtube = (id: string) => `https://www.youtube.com/watch?v=${id}`;

function timeFromNow(minutesFromNow: number): string {
  const d = new Date(Date.now() + minutesFromNow * 60 * 1000);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}:00`;
}

async function assertInstructorExists(db: Database): Promise<void> {
  const instructor = await db.query.user.findFirst({
    where: eq(schema.user.id, INSTRUCTOR_ID),
    columns: { id: true, name: true },
  });
  if (!instructor) {
    throw new Error(
      `No user found with id "${INSTRUCTOR_ID}". This script seeds a course under an existing instructor account, set SEED_INSTRUCTOR_ID or update INSTRUCTOR_ID in the script.`,
    );
  }
  console.log(
    `Seeding under instructor: ${instructor.name} (${instructor.id})`,
  );
}

async function getOrCreateCategory(db: Database): Promise<number> {
  const existing = await db.query.categories.findFirst({
    where: eq(schema.categories.slug, CATEGORY_SLUG),
    columns: { id: true },
  });
  if (existing) return existing.id;

  const [category] = await db
    .insert(schema.categories)
    .values({
      slug: CATEGORY_SLUG,
      title: 'Module Type Demo',
      description: 'Internal category for the module-type seed course.',
      thumbnail: unsplash('bf9sZBcGQl4'),
    })
    .returning();
  return category.id;
}

async function cleanupPrevious(db: Database): Promise<void> {
  const existing = await db.query.courses.findFirst({
    where: eq(schema.courses.slug, COURSE_SLUG),
    columns: { id: true },
  });
  if (!existing) return;

  console.log(`Removing previously seeded course (id ${existing.id})...`);
  await db.delete(schema.courses).where(eq(schema.courses.id, existing.id));
}

async function seedCourse(db: Database, categoryId: number): Promise<number> {
  console.log('Seeding course: Module Types Demo');

  const [course] = await db
    .insert(schema.courses)
    .values({
      slug: COURSE_SLUG,
      title: 'Module Types Demo',
      subtitle:
        'One module of each type (regular/offer/payment/notification/ad) for checking the day-wise strip end to end.',
      description:
        '<p>Not a real course, seeded to exercise every module type and status combination in one place: the day-wise circle/rectangle rendering, badge colours, the teacher-absence cancellation notice, and the offer response flow.</p>',
      isFree: false,
      isPublished: true,
      status: 'reviewed',
      price: '49.99',
      categoryId,
      level: 'beginner',
      type: 'online',
      language: 'English',
      hasCertificate: false,
      startHour: timeFromNow(90),
      endHour: timeFromNow(150),
      teacherId: INSTRUCTOR_ID,
    })
    .returning();

  await seedModules(db, course.id);

  return course.id;
}

async function seedModules(db: Database, courseId: number): Promise<void> {
  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Week 1, Getting Started',
    description: 'Already run and recorded, exercises the "completed" state.',
    order: 0,
    type: 'regular',
    joinClassUrl: 'https://meet.google.com/demo-completed',
    recordedClassUrl: youtube('rfscVS0vtbw'),
    liveStartedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    liveEndedAt: new Date(Date.now() - 60 * 60 * 1000),
    isPublished: true,
    status: 'completed',
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: false,
  });

  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Week 2, In Progress Right Now',
    description: 'Currently live, exercises the "current" pink-circle state.',
    order: 1,
    type: 'regular',
    joinClassUrl: 'https://meet.google.com/demo-live',
    liveStartedAt: new Date(Date.now() - 10 * 60 * 1000),
    isPublished: true,
    status: 'live',
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: false,
  });

  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Week 3, Teacher Unwell',
    description: 'Cancelled, exercises the absence-notice fields.',
    order: 2,
    type: 'regular',
    isPublished: true,
    status: 'cancelled',
    cancellationReason: 'Teacher unwell, class moved to next week.',
    cancelledAt: new Date(),
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: false,
  });

  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Week 4, Coming Up',
    description: 'Not started yet, exercises the "upcoming" grey state.',
    order: 3,
    type: 'regular',
    isPublished: true,
    status: 'scheduled',
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: false,
  });

  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Special Offer, Upgrade Your Plan',
    order: 4,
    type: 'offer',
    offerData: {
      layout: 'choices',
      image: unsplash('1522202176988-66273c2fd55f'),
      choices: [
        { id: 'basic', label: 'Stay on Basic' },
        { id: 'pro', label: 'Upgrade to Pro' },
      ],
    },
    isPublished: true,
    status: 'live',
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: true,
  });

  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Second Installment Due',
    order: 5,
    type: 'payment',
    offerData: {
      layout: 'cta',
      ctaUrl: 'https://pay.example.com/demo-installment',
    },
    isPublished: true,
    status: 'live',
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: true,
  });

  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Holiday Schedule Change',
    order: 6,
    type: 'notification',
    offerData: {
      layout: 'info',
    },
    isPublished: true,
    status: 'live',
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: true,
  });

  await db.insert(schema.courseModules).values({
    courseId,
    title: 'Refer a Friend, Get 20% Off',
    order: 7,
    type: 'ad',
    offerData: {
      layout: 'cta',
      ctaUrl: 'https://example.com/demo-referral',
      image: unsplash('1521737604893-d14cc237f11d'),
    },
    isPublished: true,
    status: 'live',
    createdBy: INSTRUCTOR_ID,
    isAdminCreated: true,
  });
}

function printSummary(courseId: number): void {
  console.log('\nModule-types demo seed finished.\n');
  console.log(`Course id: ${courseId}, slug: ${COURSE_SLUG}`);
  console.log(
    '8 modules seeded: completed / live / cancelled / scheduled regular classes, plus one each of offer/payment/notification/ad.',
  );
  console.log(
    "Course startHour/endHour are set ~90 minutes from now, the class-reminders cron's T-60 bucket should fire shortly after seeding if enrolled students exist.\n",
  );
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    await assertInstructorExists(db);
    await cleanupPrevious(db);

    const categoryId = await getOrCreateCategory(db);
    const courseId = await seedCourse(db, categoryId);

    printSummary(courseId);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Module-types demo seed failed:', error);
  process.exitCode = 1;
});
