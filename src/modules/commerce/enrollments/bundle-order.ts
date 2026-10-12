import { and, asc, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { schema } from '@db/schema';

export type BundleLockedReason = 'previous_unpaid' | 'previous_classes_pending';

const FINISHED_STATUSES = ['completed', 'cancelled'];

export async function computeBundleLocks(
  database: Pick<NodePgDatabase<typeof schema>, 'select'>,
  courseId: number,
  studentId: string,
): Promise<Map<number, BundleLockedReason | null>> {
  const [bundles, modules, owned] = await Promise.all([
    database
      .select({
        id: schema.moduleBundles.id,
        price: schema.moduleBundles.price,
      })
      .from(schema.moduleBundles)
      .where(eq(schema.moduleBundles.courseId, courseId))
      .orderBy(asc(schema.moduleBundles.order), asc(schema.moduleBundles.id)),
    database
      .select({
        id: schema.courseModules.id,
        bundleId: schema.courseModules.bundleId,
        status: schema.courseModules.status,
      })
      .from(schema.courseModules)
      .where(
        and(
          eq(schema.courseModules.courseId, courseId),
          eq(schema.courseModules.isPublished, true),
          eq(schema.courseModules.type, 'regular'),
        ),
      ),
    database
      .select({ moduleId: schema.moduleEnrollments.moduleId })
      .from(schema.moduleEnrollments)
      .where(
        and(
          eq(schema.moduleEnrollments.studentId, studentId),
          eq(schema.moduleEnrollments.courseId, courseId),
          inArray(schema.moduleEnrollments.status, ['active', 'completed']),
        ),
      ),
  ]);

  const ownedIds = new Set(owned.map((row) => row.moduleId));
  const locks = new Map<number, BundleLockedReason | null>();
  let carried: BundleLockedReason | null = null;

  for (const bundle of bundles) {
    locks.set(bundle.id, carried);

    const classes = modules.filter((m) => m.bundleId === bundle.id);
    if (carried || Number(bundle.price) <= 0 || classes.length === 0) continue;

    if (!classes.every((m) => ownedIds.has(m.id))) {
      carried = 'previous_unpaid';
    } else if (!classes.every((m) => FINISHED_STATUSES.includes(m.status))) {
      carried = 'previous_classes_pending';
    }
  }

  return locks;
}
