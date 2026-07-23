import 'dotenv/config';
import { inArray } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../../src/common/database/schema';

type Database = NodePgDatabase<typeof schema>;

const unsplash = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1200&q=80`;

interface AdvertisementSeed {
  title: string;
  type: string;
  placement: string;
  screen: string;
  imageUrl: string;
  linkUrl?: string;
  metadata?: Record<string, unknown>;
  attachToFirstCourse?: boolean;
}

const ADVERTISEMENTS: AdvertisementSeed[] = [
  {
    title: 'Summer Learning Sale, up to 40% off',
    type: 'banner',
    placement: 'top',
    screen: 'home',
    imageUrl: unsplash('1522202176988-66273c2fd55f'),
    linkUrl: '/courses',
    metadata: { ctaText: 'Browse courses' },
  },
  {
    title: 'Refer a friend, get $10 credit',
    type: 'inline',
    placement: 'bottom',
    screen: 'home',
    imageUrl: unsplash('1521737604893-d14cc237f11d'),
    linkUrl: '/profile',
    metadata: { ctaText: 'Learn more' },
  },
  {
    title: 'New here? Get 20% off your first course',
    type: 'popup',
    placement: 'center',
    screen: 'home',
    imageUrl: unsplash('1543269664-76bc3997d9ea'),
    linkUrl: '/courses',
    metadata: { discountPercent: 20 },
  },
  {
    title: 'Live Q&A this Friday, join the discussion',
    type: 'announcement',
    placement: 'course',
    screen: 'course-detail',
    imageUrl: unsplash('1516321318423-f06f85e504b3'),
    metadata: { ctaText: 'Add to calendar' },
    attachToFirstCourse: true,
  },
];

async function cleanupPrevious(db: Database): Promise<void> {
  console.log('Cleaning up any previously seeded advertisements...');
  const titles = ADVERTISEMENTS.map((a) => a.title);
  await db
    .delete(schema.advertisements)
    .where(inArray(schema.advertisements.title, titles));
}

async function seedAdvertisements(db: Database): Promise<void> {
  const [firstCourse] = await db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .limit(1);

  for (const ad of ADVERTISEMENTS) {
    await db.insert(schema.advertisements).values({
      title: ad.title,
      type: ad.type,
      placement: ad.placement,
      screen: ad.screen,
      imageUrl: ad.imageUrl,
      linkUrl: ad.linkUrl,
      metadata: ad.metadata,
      courseId: ad.attachToFirstCourse ? firstCourse?.id : undefined,
      isPublished: true,
    });
    console.log(`  Seeded advertisement: ${ad.title}`);
  }

  if (ADVERTISEMENTS.some((a) => a.attachToFirstCourse) && !firstCourse) {
    console.log(
      '  Note: no course exists yet, so the "course" placement ad was seeded without a courseId.',
    );
  }
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    await cleanupPrevious(db);
    await seedAdvertisements(db);
    console.log(`\nSeeded ${ADVERTISEMENTS.length} advertisements.\n`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Advertisements seed failed:', error);
  process.exitCode = 1;
});
