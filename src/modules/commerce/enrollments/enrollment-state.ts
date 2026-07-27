import { and, eq, isNotNull } from 'drizzle-orm';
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
