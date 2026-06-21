import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { DATABASE_CONNECTION } from '../database/database-connection';
import { AuthorizationService } from '../../modules/content/common/authorization.service';
import { CourseOwnershipService } from './course-ownership.service';
import { InstructorContextService } from './instructor-context.service';

function makeSession(activeOrganizationKind?: string): UserSession {
  return {
    user: { id: 'caller-1' },
    session: { activeOrganizationKind },
  } as unknown as UserSession;
}

describe('CourseOwnershipService', () => {
  const database = {
    select: jest.fn(),
  };
  const instructorContext = { tryResolveInstructorId: jest.fn() };

  let service: CourseOwnershipService;

  function mockCourseRow(row: { teacherId: string } | undefined) {
    database.select.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve(row ? [row] : []),
        }),
      }),
    });
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        CourseOwnershipService,
        AuthorizationService,
        { provide: DATABASE_CONNECTION, useValue: database },
        { provide: InstructorContextService, useValue: instructorContext },
      ],
    }).compile();
    service = moduleRef.get(CourseOwnershipService);
  });

  it('admins always pass without resolving instructor context', async () => {
    const result = await service.validateCourseOwnership(
      1,
      makeSession('platform'),
    );
    expect(result).toBe(true);
    expect(instructorContext.tryResolveInstructorId).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when the course does not exist', async () => {
    mockCourseRow(undefined);
    await expect(
      service.validateCourseOwnership(1, makeSession()),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns true when the resolved instructor owns the course', async () => {
    mockCourseRow({ teacherId: 'instructor-1' });
    instructorContext.tryResolveInstructorId.mockResolvedValue('instructor-1');
    const result = await service.validateCourseOwnership(1, makeSession());
    expect(result).toBe(true);
  });

  it('returns false when the resolved instructor does not own the course', async () => {
    mockCourseRow({ teacherId: 'someone-else' });
    instructorContext.tryResolveInstructorId.mockResolvedValue('instructor-1');
    const result = await service.validateCourseOwnership(1, makeSession());
    expect(result).toBe(false);
  });

  it('returns false when the caller has no resolvable instructor context', async () => {
    mockCourseRow({ teacherId: 'instructor-1' });
    instructorContext.tryResolveInstructorId.mockResolvedValue(null);
    const result = await service.validateCourseOwnership(1, makeSession());
    expect(result).toBe(false);
  });
});
