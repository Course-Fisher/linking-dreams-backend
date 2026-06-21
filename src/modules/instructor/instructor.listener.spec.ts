import { Test } from '@nestjs/testing';
import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';
import { InstructorListener } from './instructor.listener';

describe('InstructorListener', () => {
  let createdOrganization: { id: string; kind?: string } | undefined;
  let insertedMember: Record<string, unknown> | undefined;
  let updatedProfile: { organizationId: string } | undefined;

  const database = {
    update: jest.fn((table: unknown) => ({
      set: jest.fn((values: Record<string, unknown>) => ({
        where: jest.fn(() => {
          if (table === schema.instructorProfiles) {
            updatedProfile = values as { organizationId: string };
          }
          return Promise.resolve(undefined);
        }),
      })),
    })),
    insert: jest.fn((table: unknown) => ({
      values: jest.fn((values: Record<string, unknown>) => {
        if (table === schema.organization) {
          createdOrganization = values as { id: string; kind?: string };
          return {
            returning: jest.fn().mockResolvedValue([createdOrganization]),
          };
        }
        if (table === schema.member) {
          insertedMember = values;
        }
        return Promise.resolve(undefined);
      }),
    })),
  };

  let listener: InstructorListener;

  beforeEach(async () => {
    jest.clearAllMocks();
    createdOrganization = undefined;
    insertedMember = undefined;
    updatedProfile = undefined;

    const moduleRef = await Test.createTestingModule({
      providers: [
        InstructorListener,
        { provide: DATABASE_CONNECTION, useValue: database },
      ],
    }).compile();

    listener = moduleRef.get(InstructorListener);
  });

  it('creates an organization, an instructor-owner member row, and links the profile', async () => {
    await listener.handleProfileApproved({ userId: 'user-1', profileId: 42 });

    expect(createdOrganization).toBeDefined();
    expect(insertedMember).toMatchObject({
      organizationId: createdOrganization?.id,
      userId: 'user-1',
      role: 'instructor-owner',
    });
    expect(updatedProfile).toMatchObject({
      organizationId: createdOrganization?.id,
    });
  });
});
