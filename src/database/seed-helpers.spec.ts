jest.mock('better-auth/crypto', () => ({
  hashPassword: jest.fn(async (password: string) => `hashed_${password}`),
  verifyPassword: jest.fn(async ({ hash, password }: { hash: string; password: string }) => {
    return hash === `hashed_${password}`;
  }),
}));

import { verifyPassword } from 'better-auth/crypto';
import {
  buildCredentialAccount,
  buildEmail,
  computePricePaid,
  pickEnrollmentStatus,
} from './seed-helpers';

describe('buildEmail', () => {
  it('builds an instructor email from an index', () => {
    expect(buildEmail('instructor', 1)).toBe('instructor1@example.com');
  });

  it('builds a student email from an index', () => {
    expect(buildEmail('student', 5)).toBe('student5@example.com');
  });
});

describe('computePricePaid', () => {
  it('returns "0" for free courses', () => {
    expect(
      computePricePaid({ isFree: true, price: '49.99', discountedPrice: '39.99' }),
    ).toBe('0');
  });

  it('returns the discounted price when present', () => {
    expect(
      computePricePaid({ isFree: false, price: '49.99', discountedPrice: '39.99' }),
    ).toBe('39.99');
  });

  it('falls back to the full price when there is no discount', () => {
    expect(
      computePricePaid({ isFree: false, price: '49.99', discountedPrice: null }),
    ).toBe('49.99');
  });
});

describe('pickEnrollmentStatus', () => {
  it('marks every third student/course pairing as completed', () => {
    expect(pickEnrollmentStatus(0, 0)).toBe('completed');
    expect(pickEnrollmentStatus(1, 2)).toBe('completed');
  });

  it('marks other pairings as active', () => {
    expect(pickEnrollmentStatus(1, 0)).toBe('active');
    expect(pickEnrollmentStatus(0, 1)).toBe('active');
  });
});

describe('buildCredentialAccount', () => {
  it('produces a credential account whose hash verifies against the plain password', async () => {
    const account = await buildCredentialAccount('user-1', 'Password123!');

    expect(account.providerId).toBe('credential');
    expect(account.accountId).toBe('user-1');
    expect(account.userId).toBe('user-1');
    expect(account.password).not.toBe('Password123!');

    const isValid = await verifyPassword({
      hash: account.password,
      password: 'Password123!',
    });
    expect(isValid).toBe(true);
  });
});
