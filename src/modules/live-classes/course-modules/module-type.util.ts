import type { schema } from '@db/schema';

type ModuleType = (typeof schema.courseModules.$inferSelect)['type'];

export function isSlotType(type: ModuleType): boolean {
  return type !== 'regular';
}
