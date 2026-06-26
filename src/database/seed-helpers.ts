import { randomUUID } from 'node:crypto';

export function buildEmail(
  role: 'instructor' | 'student',
  index: number,
): string {
  return `${role}${index}@example.com`;
}

export function computePricePaid(course: {
  isFree: boolean;
  price: string | null;
  discountedPrice: string | null;
}): string {
  if (course.isFree) {
    return '0';
  }
  return course.discountedPrice ?? course.price ?? '0';
}

export function pickEnrollmentStatus(
  studentIndex: number,
  courseIndex: number,
): 'active' | 'completed' {
  return (studentIndex + courseIndex) % 3 === 0 ? 'completed' : 'active';
}

export interface CredentialAccount {
  id: string;
  accountId: string;
  providerId: 'credential';
  userId: string;
  password: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function buildCredentialAccount(
  userId: string,
  password: string,
): Promise<CredentialAccount> {
  const { hashPassword } = await import('better-auth/crypto');
  const hashed = await hashPassword(password);
  const now = new Date();
  return {
    id: randomUUID(),
    accountId: userId,
    providerId: 'credential',
    userId,
    password: hashed,
    createdAt: now,
    updatedAt: now,
  };
}
