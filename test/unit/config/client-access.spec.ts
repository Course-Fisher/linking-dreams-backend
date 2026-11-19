import { describe, expect, test } from 'bun:test';

import {
  CLIENT_ACCESS_ERROR,
  classifyAccount,
  clientAccessDenial,
  emailCollisionDenial,
  originOf,
  parseClientType,
  resolveClientType,
  signupAccountType,
} from '../../../src/config/client-access';

const base = { isPlatformMember: false, hasInstructorProfile: false };
const lenient = { requireClientType: false };

describe('parseClientType', () => {
  test('accepts known values case-insensitively', () => {
    expect(parseClientType('Dashboard')).toBe('dashboard');
    expect(parseClientType(' mobile ')).toBe('mobile');
  });

  test('returns null for missing or unknown values', () => {
    expect(parseClientType(undefined)).toBeNull();
    expect(parseClientType('web')).toBeNull();
  });
});

describe('classifyAccount', () => {
  test('platform members and admins are staff', () => {
    expect(classifyAccount({ ...base, isPlatformMember: true })).toBe('staff');
    expect(classifyAccount({ ...base, role: 'admin' })).toBe('staff');
  });

  test('instructor by role, account type or profile', () => {
    expect(classifyAccount({ ...base, role: 'instructor' })).toBe('instructor');
    expect(classifyAccount({ ...base, accountType: 'instructor' })).toBe(
      'instructor',
    );
    expect(classifyAccount({ ...base, hasInstructorProfile: true })).toBe(
      'instructor',
    );
  });

  test('everyone else, including null account type, is a student', () => {
    expect(classifyAccount({ ...base, accountType: null })).toBe('student');
    expect(classifyAccount({ ...base, accountType: 'student' })).toBe(
      'student',
    );
  });
});

describe('clientAccessDenial', () => {
  test('blocks students on the dashboard', () => {
    expect(clientAccessDenial('dashboard', 'student', lenient)?.code).toBe(
      CLIENT_ACCESS_ERROR.studentOnDashboard,
    );
  });

  test('blocks instructors and staff on mobile', () => {
    for (const kind of ['instructor', 'staff'] as const) {
      expect(clientAccessDenial('mobile', kind, lenient)?.code).toBe(
        CLIENT_ACCESS_ERROR.workspaceOnMobile,
      );
    }
  });

  test('allows matching client and account kinds', () => {
    expect(clientAccessDenial('dashboard', 'instructor', lenient)).toBeNull();
    expect(clientAccessDenial('dashboard', 'staff', lenient)).toBeNull();
    expect(clientAccessDenial('mobile', 'student', lenient)).toBeNull();
  });

  test('missing client type passes unless required', () => {
    expect(clientAccessDenial(null, 'student', lenient)).toBeNull();
    expect(
      clientAccessDenial(null, 'student', { requireClientType: true })?.code,
    ).toBe(CLIENT_ACCESS_ERROR.clientTypeRequired);
  });
});

describe('signup helpers', () => {
  test('only dashboard signups become instructor accounts', () => {
    expect(signupAccountType('dashboard')).toBe('instructor');
    expect(signupAccountType('mobile')).toBe('student');
    expect(signupAccountType(null)).toBe('student');
  });

  test('collision message names the existing account kind', () => {
    expect(emailCollisionDenial('student').code).toBe(
      CLIENT_ACCESS_ERROR.emailRegisteredAsStudent,
    );
    expect(emailCollisionDenial('instructor').code).toBe(
      CLIENT_ACCESS_ERROR.emailRegisteredAsInstructor,
    );
    expect(emailCollisionDenial('staff').code).toBe(
      CLIENT_ACCESS_ERROR.emailRegistered,
    );
  });
});

describe('resolveClientType', () => {
  const dashboardOrigins = [originOf('https://dashboard.example.com/')!];
  const resolve = (headers: Record<string, string>, method = 'POST') =>
    resolveClientType({
      headers: new Headers(headers),
      method,
      dashboardOrigins,
    });

  test('explicit header wins', () => {
    expect(resolve({ 'x-client-type': 'mobile' })).toBe('mobile');
  });

  test('dashboard origin is the dashboard', () => {
    expect(resolve({ origin: 'https://dashboard.example.com' })).toBe(
      'dashboard',
    );
  });

  test('requests without an origin are the mobile app', () => {
    expect(resolve({})).toBe('mobile');
    expect(resolve({ 'expo-origin': 'app://' })).toBe('mobile');
  });

  test('other origins and browser navigations stay unclassified', () => {
    expect(resolve({ origin: 'https://portal.example.com' })).toBeNull();
    expect(resolve({}, 'GET')).toBeNull();
  });
});
