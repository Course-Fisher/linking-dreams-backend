import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { schema } from '@db/schema';

export const PENDING_VERIFICATION = 'pending_verification' as const;

export async function hasPendingVerification(
  database: NodePgDatabase<typeof schema>,
  studentId: string,
  courseId: number,
): Promise<boolean> {
  const pending = await database.query.transactions.findFirst({
    where: and(
      eq(schema.transactions.courseId, courseId),
      eq(schema.transactions.studentId, studentId),
      eq(schema.transactions.status, 'pending'),
      isNotNull(schema.transactions.paymentProofUrl),
    ),
    columns: { id: true },
  });

  return pending !== undefined;
}

export type PendingPayment = {
  transactionId: number;
  paymentState: 'awaiting_proof' | 'in_review';
  amount: string;
  bundleIds: number[];
  moduleIds: number[];
};

export async function findPendingPayment(
  database: NodePgDatabase<typeof schema>,
  studentId: string,
  courseId: number,
): Promise<PendingPayment | null> {
  const pending = await database.query.transactions.findFirst({
    where: and(
      eq(schema.transactions.courseId, courseId),
      eq(schema.transactions.studentId, studentId),
      eq(schema.transactions.status, 'pending'),
    ),
    orderBy: desc(schema.transactions.createdAt),
    columns: { id: true, amount: true, paymentProofUrl: true },
  });
  if (!pending) return null;

  const [bundles, modules] = await Promise.all([
    database
      .select({ bundleId: schema.transactionBundles.bundleId })
      .from(schema.transactionBundles)
      .where(eq(schema.transactionBundles.transactionId, pending.id)),
    database
      .select({ moduleId: schema.transactionModules.moduleId })
      .from(schema.transactionModules)
      .where(eq(schema.transactionModules.transactionId, pending.id)),
  ]);

  return {
    transactionId: pending.id,
    paymentState: pending.paymentProofUrl ? 'in_review' : 'awaiting_proof',
    amount: pending.amount,
    bundleIds: bundles.map((b) => b.bundleId),
    moduleIds: modules.map((m) => m.moduleId),
  };
}
