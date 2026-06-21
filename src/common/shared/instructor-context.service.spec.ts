import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { DATABASE_CONNECTION } from '../database/database-connection';
import { InstructorContextService } from './instructor-context.service';

function makeSession(activeOrganizationId?: string): UserSession {
  return {
    user: { id: 'caller-1' },
    session: { activeOrganizationId },
  } as unknown as UserSession;
}

describe('InstructorContextService', () => {
  const database = {
    query: {
      instructorProfiles: { findFirst: jest.fn() },
    },
  };

  let service: InstructorContextService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        InstructorContextService,
        { provide: DATABASE_CONNECTION, useValue: database },
      ],
    }).compile();
    service = moduleRef.get(InstructorContextService);
  });

  it('returns null when there is no active organization', async () => {
    const result = await service.tryResolveInstructorId(makeSession(undefined));
    expect(result).toBeNull();
    expect(database.query.instructorProfiles.findFirst).not.toHaveBeenCalled();
  });

  it('returns null when the active organization has no linked instructor profile', async () => {
    database.query.instructorProfiles.findFirst.mockResolvedValue(undefined);
    const result = await service.tryResolveInstructorId(
      makeSession('org_platform'),
    );
    expect(result).toBeNull();
  });

  it('returns the instructor profile userId for an instructor org', async () => {
    database.query.instructorProfiles.findFirst.mockResolvedValue({
      userId: 'instructor-1',
    });
    const result = await service.tryResolveInstructorId(
      makeSession('org_instructor_1'),
    );
    expect(result).toBe('instructor-1');
  });

  it('resolveInstructorId throws ForbiddenException when unresolvable', async () => {
    database.query.instructorProfiles.findFirst.mockResolvedValue(undefined);
    await expect(
      service.resolveInstructorId(makeSession('org_platform')),
    ).rejects.toThrow(ForbiddenException);
  });

  it('resolveInstructorId returns the id when resolvable', async () => {
    database.query.instructorProfiles.findFirst.mockResolvedValue({
      userId: 'instructor-1',
    });
    const result = await service.resolveInstructorId(
      makeSession('org_instructor_1'),
    );
    expect(result).toBe('instructor-1');
  });
});
