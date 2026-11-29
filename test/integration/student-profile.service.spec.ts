import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { StudentsService } from '../../src/modules/users/students/students.service';
import { UpdateStudentProfileDto } from '../../src/modules/users/students/dto/update-student-profile.dto';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';
import { studentSession } from '../helpers/session';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);
const service = new StudentsService(
  handle.db,
  ...(Array(6).fill({}) as [never, never, never, never, never, never]),
);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function student() {
  const user = await factories.user({ name: 'Asha Rai' });
  return { user, session: studentSession(user.id) };
}

async function errorsFor(payload: Record<string, unknown>) {
  const dto = plainToInstance(UpdateStudentProfileDto, payload);
  return (await validate(dto)).map((error) => error.property);
}

describe('student profile', () => {
  test('a new profile lists every starred field that is still missing', async () => {
    const { session } = await student();

    const profile = await service.getMyProfile(session);

    expect(profile.isProfileComplete).toBe(false);
    expect(profile.missingFields).toEqual([
      'phoneNumber',
      'dateOfBirth',
      'academic',
      'currentAddress',
      'homeAddress',
    ]);
  });

  test('saving both addresses and the other fields completes the profile', async () => {
    const { session } = await student();

    const updated = await service.updateMyProfile(
      {
        phoneNumber: '+9779800000000',
        dateOfBirth: '2002-04-12',
        academic: 'plus_two',
        occupation: 'student',
        currentAddress: 'Kathmandu',
        homeAddress: 'Pokhara',
      },
      session,
    );

    expect(updated.missingFields).toEqual([]);
    expect(updated.isProfileComplete).toBe(true);
    expect(updated.currentAddress).toBe('Kathmandu');
    expect(updated.homeAddress).toBe('Pokhara');
    expect(updated.occupation).toBe('student');
  });

  test('the legacy address field keeps working for older app versions', async () => {
    const { session } = await student();

    const updated = await service.updateMyProfile(
      { address: 'Lalitpur' },
      session,
    );

    expect(updated.currentAddress).toBe('Lalitpur');
    expect(updated.address).toBe('Lalitpur');
  });

  test('isProfileComplete only depends on the phone number', async () => {
    const { session } = await student();

    const updated = await service.updateMyProfile(
      { phoneNumber: '+9779800000000' },
      session,
    );

    expect(updated.isProfileComplete).toBe(true);
    expect(updated.missingFields).toContain('homeAddress');
  });

  test('offers the dropdown options to the app', () => {
    const options = service.getProfileOptions();

    expect(options.academicBackgrounds.map((item) => item.value)).toContain(
      'plus_two',
    );
    expect(options.occupations.map((item) => item.value)).toEqual([
      'student',
      'employed',
      'self_employed',
      'job_seeker',
      'other',
    ]);
  });
});

describe('profile payload validation', () => {
  test('accepts a known occupation and rejects an unknown one', async () => {
    expect(await errorsFor({ occupation: 'employed' })).toEqual([]);
    expect(await errorsFor({ occupation: 'astronaut' })).toEqual([
      'occupation',
    ]);
  });

  test('still accepts older free-text academic values', async () => {
    expect(await errorsFor({ academic: 'BBA 2nd year' })).toEqual([]);
  });

  test('limits the length of both addresses', async () => {
    const long = 'x'.repeat(501);

    expect(
      (await errorsFor({ currentAddress: long, homeAddress: long })).sort(),
    ).toEqual(['currentAddress', 'homeAddress']);
  });
});

describe('interests prompt', () => {
  test('a new student is asked once, then skip clears it', async () => {
    const { session } = await student();

    expect((await service.getMyProfile(session)).needsInterests).toBe(true);
    await service.skipPreferences(session);
    expect((await service.getMyProfile(session)).needsInterests).toBe(false);
  });
});
