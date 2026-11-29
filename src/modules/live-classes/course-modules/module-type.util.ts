import { and, eq, ne, or } from 'drizzle-orm';

import { schema } from '@db/schema';

type ModuleType = (typeof schema.courseModules.$inferSelect)['type'];

export function isSlotType(type: ModuleType): boolean {
  return type !== 'regular';
}

export function visibleToStudents() {
  return and(
    eq(schema.courseModules.isPublished, true),
    or(
      eq(schema.courseModules.type, 'regular'),
      ne(schema.courseModules.status, 'draft'),
    ),
  );
}
