import { randomUUID } from 'node:crypto';
import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';

const PLATFORM_ORG_SLUG = 'platform';
const PLATFORM_ORG_NAME = 'Platform';

interface OrganizationApi {
  listOrganizations: (args: {
    headers: Headers;
  }) => Promise<Array<{ id: string; slug: string }>>;
  createOrganization: (args: {
    headers: Headers;
    body: { name: string; slug: string };
  }) => Promise<{ id: string; slug: string }>;
  listMembers: (args: {
    headers: Headers;
    query: { organizationId: string };
  }) => Promise<{ members: Array<{ userId: string }> }>;
  addMember: (args: {
    headers: Headers;
    body: { organizationId: string; userId: string; role: string };
  }) => Promise<unknown>;
  updateMemberRole: (args: {
    headers: Headers;
    body: { organizationId: string; memberId: string; role: string };
  }) => Promise<unknown>;
  removeMember: (args: {
    headers: Headers;
    body: { organizationId: string; memberIdOrEmail: string };
  }) => Promise<unknown>;
  listOrgRoles: (args: {
    headers: Headers;
    query: { organizationId: string };
  }) => Promise<unknown>;
  createOrgRole: (args: {
    headers: Headers;
    body: {
      organizationId: string;
      role: string;
      permission: Record<string, string[]>;
    };
  }) => Promise<unknown>;
  updateOrgRole: (args: {
    headers: Headers;
    body: {
      organizationId: string;
      roleId: string;
      data: { permission: Record<string, string[]> };
    };
  }) => Promise<unknown>;
  deleteOrgRole: (args: {
    headers: Headers;
    body: { organizationId: string; roleId: string };
  }) => Promise<unknown>;
}

@Injectable()
export class OrganizationService implements OnApplicationBootstrap {
  constructor(
    private readonly authService: AuthService<{ api: OrganizationApi }>,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async onApplicationBootstrap() {
    const organization = await this.getOrCreatePlatformOrganizationDirect();
    await this.promoteAdminsWithoutMembershipDirect(organization.id);
  }

  private async getOrCreatePlatformOrganizationDirect() {
    const existing = await this.database.query.organization.findFirst({
      where: eq(schema.organization.slug, PLATFORM_ORG_SLUG),
    });
    if (existing) {
      return existing;
    }

    const [created] = await this.database
      .insert(schema.organization)
      .values({
        id: randomUUID(),
        name: PLATFORM_ORG_NAME,
        slug: PLATFORM_ORG_SLUG,
      })
      .returning();
    return created;
  }

  private async promoteAdminsWithoutMembershipDirect(organizationId: string) {
    const [members, adminUsers] = await Promise.all([
      this.database.query.member.findMany({
        where: eq(schema.member.organizationId, organizationId),
      }),
      this.database.query.user.findMany({
        where: eq(schema.user.role, 'admin'),
      }),
    ]);

    const memberUserIds = new Set(members.map((member) => member.userId));

    const adminsWithoutMembership = adminUsers.filter(
      (admin) => !memberUserIds.has(admin.id),
    );

    for (const admin of adminsWithoutMembership) {
      await this.database.insert(schema.member).values({
        id: randomUUID(),
        organizationId,
        userId: admin.id,
        role: 'owner',
      });
    }
  }

  private async getPlatformOrganization(headers: Headers) {
    const organizations = await this.authService.api.listOrganizations({
      headers,
    });
    const existing = organizations.find(
      (org) => org.slug === PLATFORM_ORG_SLUG,
    );
    if (existing) {
      return existing;
    }

    return this.authService.api.createOrganization({
      headers,
      body: { name: PLATFORM_ORG_NAME, slug: PLATFORM_ORG_SLUG },
    });
  }

  async listMembers(headers: Headers) {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.listMembers({
      headers,
      query: { organizationId: organization.id },
    });
  }

  async addMember(headers: Headers, userId: string, role = 'member') {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.addMember({
      headers,
      body: { organizationId: organization.id, userId, role },
    });
  }

  async updateMemberRole(headers: Headers, memberId: string, role: string) {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.updateMemberRole({
      headers,
      body: { organizationId: organization.id, memberId, role },
    });
  }

  async removeMember(headers: Headers, memberId: string) {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.removeMember({
      headers,
      body: { organizationId: organization.id, memberIdOrEmail: memberId },
    });
  }

  async listRoles(headers: Headers) {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.listOrgRoles({
      headers,
      query: { organizationId: organization.id },
    });
  }

  async createRole(
    headers: Headers,
    name: string,
    permission: Record<string, string[]>,
  ) {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.createOrgRole({
      headers,
      body: { organizationId: organization.id, role: name, permission },
    });
  }

  async updateRole(
    headers: Headers,
    roleId: string,
    permission: Record<string, string[]>,
  ) {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.updateOrgRole({
      headers,
      body: { organizationId: organization.id, roleId, data: { permission } },
    });
  }

  async deleteRole(headers: Headers, roleId: string) {
    const organization = await this.getPlatformOrganization(headers);
    return this.authService.api.deleteOrgRole({
      headers,
      body: { organizationId: organization.id, roleId },
    });
  }
}
