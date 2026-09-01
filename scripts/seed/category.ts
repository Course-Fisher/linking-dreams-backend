import { eq } from 'drizzle-orm';

import { schema } from '../../src/common/database/schema';
import { type Database, isEntrypoint, runSeed } from '../utils/db';
import { unsplash } from '../utils/media';

export const CATEGORY_SLUG = 'data-science';

export async function getOrCreateCategory(db: Database): Promise<number> {
  const existing = await db.query.categories.findFirst({
    where: eq(schema.categories.slug, CATEGORY_SLUG),
    columns: { id: true },
  });
  if (existing) {
    console.log(`Reusing category: ${CATEGORY_SLUG} (${existing.id})`);
    return existing.id;
  }

  const [category] = await db
    .insert(schema.categories)
    .values({
      slug: CATEGORY_SLUG,
      title: 'Data Science',
      description:
        'Python, statistics, machine learning and deep learning, turning raw data into models you can actually ship.',
      thumbnail: unsplash('bf9sZBcGQl4'),
    })
    .returning();

  console.log(`Created category: ${CATEGORY_SLUG} (${category.id})`);
  return category.id;
}

if (isEntrypoint(__filename)) {
  runSeed('category', async (db) => {
    await getOrCreateCategory(db);
  });
}
