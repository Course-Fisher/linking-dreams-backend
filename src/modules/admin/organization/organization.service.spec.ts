jest.mock('@thallesp/nestjs-better-auth', () => ({
  AuthService: class AuthService {},
}));

import { Test } from '@nestjs/testing';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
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

  const database = {
    query: {
      user: {
        findMany: jest.fn(),
      },
    },
  };

  let service: OrganizationService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        OrganizationService,
        { provide: AuthService, useValue: { api: authApi } },
        { provide: DATABASE_CONNECTION, useValue: database },
      ],
    }).compile();

    service = moduleRef.get(OrganizationService);
  });

  it('creates the platform organization when it does not exist', async () => {
    authApi.listOrganizations.mockResolvedValue([]);
    authApi.createOrganization.mockResolvedValue({
      id: 'org_1',
      slug: 'platform',
    });
    authApi.listMembers.mockResolvedValue({ members: [] });
    database.query.user.findMany.mockResolvedValue([]);

    await service.onApplicationBootstrap();

    expect(authApi.createOrganization).toHaveBeenCalledWith({
      body: { name: 'Platform', slug: 'platform' },
    });
  });

  it('does not recreate the platform organization when it already exists', async () => {
    authApi.listOrganizations.mockResolvedValue([
      { id: 'org_1', slug: 'platform' },
    ]);
    authApi.listMembers.mockResolvedValue({ members: [] });
    database.query.user.findMany.mockResolvedValue([]);

    await service.onApplicationBootstrap();

    expect(authApi.createOrganization).not.toHaveBeenCalled();
  });

  it('promotes existing admin users with no membership to owner', async () => {
    authApi.listOrganizations.mockResolvedValue([
      { id: 'org_1', slug: 'platform' },
    ]);
    authApi.listMembers.mockResolvedValue({
      members: [{ userId: 'user_already_member' }],
    });
    database.query.user.findMany.mockResolvedValue([
      { id: 'user_already_member', role: 'admin' },
      { id: 'user_new_admin', role: 'admin' },
    ]);

    await service.onApplicationBootstrap();

    expect(authApi.addMember).toHaveBeenCalledTimes(1);
    expect(authApi.addMember).toHaveBeenCalledWith({
      body: {
        organizationId: 'org_1',
        userId: 'user_new_admin',
        role: 'owner',
      },
    });
  });
});
