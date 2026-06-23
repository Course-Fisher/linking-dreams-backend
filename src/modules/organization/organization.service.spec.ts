jest.mock('@thallesp/nestjs-better-auth', () => ({
  AuthService: class AuthService {},
}));

import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';
import { OrganizationService } from './organization.service';

describe('OrganizationService', () => {
  const authApi = {
    listOrganizations: jest.fn(),
    createOrganization: jest.fn(),
    listMembers: jest.fn(),
    addMember: jest.fn(),
    removeMember: jest.fn(),
    updateMemberRole: jest.fn(),
    listOrgRoles: jest.fn(),
    createOrgRole: jest.fn(),
    updateOrgRole: jest.fn(),
    deleteOrgRole: jest.fn(),
  };

  const configService = {
    get: jest.fn(),
  };

  let createdOrganization:
    | { id: string; slug: string; kind?: string }
    | undefined;
  const insertedMembers: Array<{
    id: string;
    organizationId: string;
    userId: string;
    role: string;
  }> = [];

  const database = {
    query: {
      organization: { findFirst: jest.fn() },
      member: { findMany: jest.fn() },
      user: { findMany: jest.fn(), findFirst: jest.fn() },
    },
    insert: jest.fn((table: unknown) => ({
      values: jest.fn((values: Record<string, unknown>) => {
        if (table === schema.organization) {
          createdOrganization = values as {
            id: string;
            slug: string;
            kind?: string;
          };
          return {
            returning: jest.fn().mockResolvedValue([createdOrganization]),
          };
        }
        insertedMembers.push(
          values as {
            id: string;
            organizationId: string;
            userId: string;
            role: string;
          },
        );
        return Promise.resolve(undefined);
      }),
    })),
  };

  let service: OrganizationService;

  beforeEach(async () => {
    jest.clearAllMocks();
    insertedMembers.length = 0;
    createdOrganization = undefined;
    configService.get.mockReturnValue('');

    const moduleRef = await Test.createTestingModule({
      providers: [
        OrganizationService,
        { provide: AuthService, useValue: { api: authApi } },
        { provide: DATABASE_CONNECTION, useValue: database },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = moduleRef.get(OrganizationService);
  });

  it('creates the platform organization when it does not exist', async () => {
    database.query.organization.findFirst.mockResolvedValue(undefined);
    database.query.member.findMany.mockResolvedValue([]);
    database.query.user.findMany.mockResolvedValue([]);

    await service.onApplicationBootstrap();

    expect(database.insert).toHaveBeenCalledWith(schema.organization);
    expect(createdOrganization?.slug).toBe('platform');
    expect(createdOrganization?.kind).toBe('platform');
  });

  it('does not recreate the platform organization when it already exists', async () => {
    database.query.organization.findFirst.mockResolvedValue({
      id: 'org_1',
      slug: 'platform',
    });
    database.query.member.findMany.mockResolvedValue([]);
    database.query.user.findMany.mockResolvedValue([]);

    await service.onApplicationBootstrap();

    expect(database.insert).not.toHaveBeenCalledWith(schema.organization);
  });

  it('promotes existing admin users with no membership to owner', async () => {
    database.query.organization.findFirst.mockResolvedValue({
      id: 'org_1',
      slug: 'platform',
    });
    database.query.member.findMany.mockResolvedValue([
      { userId: 'user_already_member' },
    ]);
    configService.get.mockReturnValue(
      'member@example.com,new-admin@example.com',
    );
    database.query.user.findMany.mockResolvedValue([
      { id: 'user_already_member', email: 'member@example.com' },
      { id: 'user_new_admin', email: 'new-admin@example.com' },
    ]);

    await service.onApplicationBootstrap();

    expect(insertedMembers).toHaveLength(1);
    expect(insertedMembers[0]).toMatchObject({
      organizationId: 'org_1',
      userId: 'user_new_admin',
      role: 'owner',
    });
  });

  describe('getCurrentOrganization', () => {
    it('returns the platform resource list for a platform org', async () => {
      database.query.organization.findFirst.mockResolvedValue({
        id: 'org_1',
        name: 'Platform',
        slug: 'platform',
        kind: 'platform',
      });

      const result = await service.getCurrentOrganization({
        activeOrganizationId: 'org_1',
      });

      expect(result.kind).toBe('platform');
      expect(result.resources).toContain('banners');
      expect(result.resources).toContain('courses');
    });

    it('returns the instructor resource subset for an instructor org', async () => {
      database.query.organization.findFirst.mockResolvedValue({
        id: 'org_2',
        name: 'Instructor 1',
        slug: 'instructor-1',
        kind: 'instructor',
      });

      const result = await service.getCurrentOrganization({
        activeOrganizationId: 'org_2',
      });

      expect(result.kind).toBe('instructor');
      expect(result.resources).toEqual([
        'courses',
        'students',
        'transactions',
        'reviews',
        'announcements',
      ]);
    });
  });

  describe('addMember', () => {
    it('throws NotFoundException when no user exists with the given email', async () => {
      database.query.organization.findFirst.mockResolvedValue({
        id: 'org_1',
        kind: 'platform',
      });
      database.query.user.findFirst = jest.fn().mockResolvedValue(undefined);

      await expect(
        service.addMember(
          new Headers(),
          { activeOrganizationId: 'org_1' },
          'missing@example.com',
        ),
      ).rejects.toThrow('No user found with email missing@example.com');
    });

    it('calls authService.api.addMember with the resolved userId', async () => {
      database.query.organization.findFirst.mockResolvedValue({
        id: 'org_1',
        kind: 'platform',
      });
      database.query.user.findFirst = jest
        .fn()
        .mockResolvedValue({ id: 'user_42', email: 'found@example.com' });
      authApi.addMember.mockResolvedValue({ ok: true });

      const result = await service.addMember(
        new Headers(),
        { activeOrganizationId: 'org_1' },
        'found@example.com',
        'member',
      );

      expect(authApi.addMember).toHaveBeenCalledWith({
        headers: expect.any(Headers),
        body: { organizationId: 'org_1', userId: 'user_42', role: 'member' },
      });
      expect(result).toEqual({ ok: true });
    });
  });
});
