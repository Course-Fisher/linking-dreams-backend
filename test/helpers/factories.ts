import { schema } from '@db/schema';
import type { TestDatabase } from './database';

let sequence = 0;

function next() {
  sequence += 1;
  return sequence;
}

type UserInsert = typeof schema.user.$inferInsert;
type CourseInsert = typeof schema.courses.$inferInsert;

export function createFactories(db: TestDatabase) {
  return {
    async user(overrides: Partial<UserInsert> = {}) {
      const n = next();
      const [row] = await db
        .insert(schema.user)
        .values({
          id: `user-${n}`,
          name: `User ${n}`,
          email: `user${n}@example.com`,
          ...overrides,
        })
        .returning();
      return row;
    },

    async course(teacherId: string, overrides: Partial<CourseInsert> = {}) {
      const n = next();
      const [row] = await db
        .insert(schema.courses)
        .values({
          slug: `course-${n}`,
          title: `Course ${n}`,
          description: `Description ${n}`,
          teacherId,
          ...overrides,
        })
        .returning();
      return row;
    },
  };
}

export type Factories = ReturnType<typeof createFactories>;
