import { randomUUID } from 'node:crypto';

import { hashPassword, SCRYPT_PARAMS } from '../../src/config/password';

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
  const hashed = await hashPassword(password, SCRYPT_PARAMS);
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
