import { randomUUID } from 'node:crypto';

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
