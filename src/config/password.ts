import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export interface ScryptParams {
  N: number;
  r: number;
  p: number;
  dkLen: number;
}

export const BETTER_AUTH_SCRYPT: ScryptParams = {
  N: 16384,
  r: 16,
  p: 1,
  dkLen: 64,
};

function derive(
  password: string,
  salt: string,
  params: ScryptParams,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      params.dkLen,
      {
        N: params.N,
        r: params.r,
        p: params.p,
        maxmem: 128 * params.N * params.r * 2,
      },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export async function hashPassword(
  password: string,
  params: ScryptParams,
): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, params);
  return `${salt}:${key.toString('hex')}`;
}

export async function verifyPassword(
  hash: string,
  password: string,
  candidates: ScryptParams[],
): Promise<boolean> {
  const [salt, key] = hash.split(':');
  if (!salt || !key) return false;

  const expected = Buffer.from(key, 'hex');
  for (const params of candidates) {
    try {
      const derived = await derive(password, salt, params);
      if (
        derived.length === expected.length &&
        timingSafeEqual(derived, expected)
      ) {
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

export const SCRYPT_PARAMS: ScryptParams = {
  N: 8192,
  r: 8,
  p: 1,
  dkLen: 64,
};

export const VERIFY_CANDIDATES: ScryptParams[] = [
  SCRYPT_PARAMS,
  BETTER_AUTH_SCRYPT,
];
