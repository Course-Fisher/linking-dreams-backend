import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { and, count, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  instructorOwnerRole,
  memberRole,
  ownerRole,
  PLATFORM_ORG_NAME,
  PLATFORM_ORG_SLUG,
} from '@config/auth';
import { UpdateMemberProfileDto } from './dto/update-member-profile.dto';

const INSTRUCTOR_FULL_ACCESS_ROLE = 'instructor-owner';

const STATIC_ROLES_BY_KIND: Record<
  string,
  Record<string, { statements: Record<string, readonly string[]> }>
> = {
  platform: { owner: ownerRole, member: memberRole },
  instructor: { 'instructor-owner': instructorOwnerRole, member: memberRole },
};

export const SCOPED_RESOURCES = ['courses', 'enrollments'] as const;
type ScopedResource = (typeof SCOPED_RESOURCES)[number];

function groupScopes(
  rows: Array<{
    resource: string;
    categoryId: number | null;
    courseId: number | null;
    instructorId: string | null;
  }>,
): Record<
  string,
  { categoryIds: number[]; courseIds: number[]; instructorIds: string[] }
> {
  const grouped: Record<
    string,
    { categoryIds: number[]; courseIds: number[]; instructorIds: string[] }
  > = {};
  for (const row of rows) {
    const entry = (grouped[row.resource] ??= {
      categoryIds: [],
      courseIds: [],
      instructorIds: [],
    });
    if (row.categoryId !== null) entry.categoryIds.push(row.categoryId);
    if (row.courseId !== null) entry.courseIds.push(row.courseId);
    if (row.instructorId !== null) entry.instructorIds.push(row.instructorId);
  }
  return grouped;
}

const ORG_KIND_RESOURCES: Record<string, readonly string[]> = {
  platform: [
    'dashboard',
    'courses',
    'categories',
    'enrollments',
    'advertisements',
    'banners',
    'faqs',
    'announcements',
    'transactions',
    'coupons',
    'refunds',
    'finance',
    'finance_daybook',
    'finance_ledger',
    'instructors',
    'students',
    'reviews',
    'notifications',
    'activity',
    'settings',
    'organization',
    'ac',
  ],
  instructor: [
    'dashboard',
    'courses',
    'enrollments',
    'students',
    'transactions',
    'reviews',
    'announcements',
    'organization',
  ],
};

interface OrganizationApi {
  listMembers: (args: {
    headers: Headers;
    query: { organizationId: string };
  }) => Promise<{ members: Array<{ id: string; userId: string }> }>;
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
  hasPermission: (args: {
    headers: Headers;
    body: {
      organizationId?: string;
      permissions: Record<string, string[]>;
    };
  }) => Promise<{ error: string | null; success: boolean }>;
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
  createInvitation: (args: {
    headers: Headers;
    body: { organizationId: string; email: string; role: string };
  }) => Promise<unknown>;
  listInvitations: (args: {
    headers: Headers;
    query: { organizationId: string };
  }) => Promise<unknown>;
  acceptInvitation: (args: {
    headers: Headers;
    body: { invitationId: string };
  }) => Promise<unknown>;
  cancelInvitation: (args: {
    headers: Headers;
    body: { invitationId: string };
  }) => Promise<unknown>;
}

@Injectable()
export class OrganizationService implements OnApplicationBootstrap {
  constructor(
    private readonly authService: AuthService<{ api: OrganizationApi }>,
    private readonly configService: ConfigService,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async onApplicationBootstrap() {
    const organization = await this.getOrCreatePlatformOrganizationDirect();
    await this.promoteConfiguredAdminsWithoutMembership(organization.id);
  }

  async getPlatformAdminUserIds(): Promise<string[]> {
    const rows = await this.database
      .select({ userId: schema.member.userId })
      .from(schema.member)
      .innerJoin(
        schema.organization,
        eq(schema.member.organizationId, schema.organization.id),
      )
      .where(eq(schema.organization.slug, PLATFORM_ORG_SLUG));

    return rows.map((row) => row.userId);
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
        kind: 'platform',
      })
      .returning();
    return created;
  }

  private async promoteConfiguredAdminsWithoutMembership(
    organizationId: string,
  ) {
    const adminEmails = (this.configService.get<string>('ADMIN_EMAILS') ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.length > 0);

    if (adminEmails.length === 0) {
      return;
    }

    const [members, adminUsers] = await Promise.all([
      this.database.query.member.findMany({
        where: eq(schema.member.organizationId, organizationId),
      }),
      this.database.query.user.findMany({
        where: inArray(schema.user.email, adminEmails),
      }),
    ]);

    const memberUserIds = new Set(members.map((member) => member.userId));

    const adminsWithoutMembership = adminUsers.filter(
      (admin) => !memberUserIds.has(admin.id),
    );

    if (adminsWithoutMembership.length === 0) {
      return;
    }

    await this.database.insert(schema.member).values(
      adminsWithoutMembership.map((admin) => ({
        id: randomUUID(),
        organizationId,
        userId: admin.id,
        role: 'owner',
      })),
    );
  }

  private async getActiveOrganization(session: {
    activeOrganizationId?: string;
  }) {
    if (!session.activeOrganizationId) {
      throw new ForbiddenException('No active organization for this session');
    }
    const organization = await this.database.query.organization.findFirst({
      where: eq(schema.organization.id, session.activeOrganizationId),
    });
    if (!organization) {
      throw new ForbiddenException('Active organization not found');
    }
    return organization;
  }

  async getCurrentOrganization(
    headers: Headers,
    session: { activeOrganizationId?: string },
  ) {
    const organization = await this.getActiveOrganization(session);

    const hasFullAccess = await this.hasFullAccess(headers, organization.id);

    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      kind: organization.kind,
      resources: hasFullAccess
        ? (ORG_KIND_RESOURCES[organization.kind] ?? [])
        : [],
    };
  }

  private async hasFullAccess(
    headers: Headers,
    organizationId: string,
  ): Promise<boolean> {
    try {
      const { success } = await this.authService.api.hasPermission({
        headers,
        body: {
          organizationId,
          permissions: { courses: ['update'] },
        },
      });
      return success;
    } catch {
      return false;
    }
  }

  async listMembers(
    headers: Headers,
    session: { activeOrganizationId?: string },
  ) {
    const organization = await this.getActiveOrganization(session);
    const result = await this.authService.api.listMembers({
      headers,
      query: { organizationId: organization.id },
    });

    const profiles = await this.database.query.member.findMany({
      where: eq(schema.member.organizationId, organization.id),
      columns: {
        id: true,
        designation: true,
        department: true,
        lineManagerId: true,
      },
      with: { scopes: true },
    });
    const byId = new Map(profiles.map((profile) => [profile.id, profile]));

    return {
      ...result,
      members: result.members.map((member) => {
        const profile = byId.get((member as { id?: string }).id ?? '');
        return {
          ...member,
          designation: profile?.designation ?? null,
          department: profile?.department ?? null,
          lineManagerId: profile?.lineManagerId ?? null,
          scopes: groupScopes(profile?.scopes ?? []),
        };
      }),
    };
  }

  async updateMemberProfile(
    headers: Headers,
    session: { activeOrganizationId?: string },
    memberId: string,
    dto: UpdateMemberProfileDto,
  ) {
    const organization = await this.getActiveOrganization(session);

    const target = await this.database.query.member.findFirst({
      where: and(
        eq(schema.member.id, memberId),
        eq(schema.member.organizationId, organization.id),
      ),
    });
    if (!target) {
      throw new NotFoundException('Member not found in this organization');
    }

    if (dto.lineManagerId) {
      if (dto.lineManagerId === memberId) {
        throw new BadRequestException(
          'A member cannot be their own line manager',
        );
      }
      const manager = await this.database.query.member.findFirst({
        where: and(
          eq(schema.member.id, dto.lineManagerId),
          eq(schema.member.organizationId, organization.id),
        ),
      });
      if (!manager) {
        throw new BadRequestException(
          'Line manager must be a member of this organization',
        );
      }
    }

    if (dto.role !== undefined && dto.role !== target.role) {
      await this.updateMemberRole(headers, session, memberId, dto.role);
    }

    const scopes = dto.scopes;
    if (scopes) {
      for (const resource of Object.keys(scopes)) {
        if (!SCOPED_RESOURCES.includes(resource as ScopedResource)) {
          throw new BadRequestException(
            `Resource '${resource}' does not support course scoping`,
          );
        }
      }
    }

    await this.database.transaction(async (tx) => {
      const profile: Record<string, string | null> = {};
      if (dto.designation !== undefined) profile.designation = dto.designation;
      if (dto.department !== undefined) profile.department = dto.department;
      if (dto.lineManagerId !== undefined) {
        profile.lineManagerId = dto.lineManagerId;
      }
      if (Object.keys(profile).length > 0) {
        await tx
          .update(schema.member)
          .set(profile)
          .where(eq(schema.member.id, memberId));
      }

      if (!scopes) return;

      for (const [resource, scope] of Object.entries(scopes)) {
        await tx
          .delete(schema.memberScope)
          .where(
            and(
              eq(schema.memberScope.memberId, memberId),
              eq(schema.memberScope.resource, resource),
            ),
          );

        const rows = [
          ...(scope.categoryIds ?? []).map((categoryId) => ({
            scopeType: 'category',
            categoryId,
          })),
          ...(scope.courseIds ?? []).map((courseId) => ({
            scopeType: 'course',
            courseId,
          })),
          ...(scope.instructorIds ?? []).map((instructorId) => ({
            scopeType: 'instructor',
            instructorId,
          })),
        ];

        if (rows.length === 0) continue;

        await tx.insert(schema.memberScope).values(
          rows.map((row) => ({
            id: randomUUID(),
            memberId,
            resource,
            ...row,
          })),
        );
      }
    });

    return { success: true };
  }

  async addMember(
    headers: Headers,
    session: { activeOrganizationId?: string },
    email: string,
    role = 'member',
  ) {
    const [organization, user] = await Promise.all([
      this.getActiveOrganization(session),
      this.database.query.user.findFirst({
        where: eq(schema.user.email, email),
      }),
    ]);

    if (!user) {
      throw new NotFoundException(
        `No user found with email ${email}. Ask them to sign up first.`,
      );
    }

    return this.authService.api.addMember({
      headers,
      body: { organizationId: organization.id, userId: user.id, role },
    });
  }

  async updateMemberRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    memberId: string,
    role: string,
  ) {
    const organization = await this.getActiveOrganization(session);
    await this.assertNotRemovingLastFullAccessMember(
      organization.id,
      organization.kind,
      memberId,
      role,
    );
    return this.authService.api.updateMemberRole({
      headers,
      body: { organizationId: organization.id, memberId, role },
    });
  }

  async removeMember(
    headers: Headers,
    session: { activeOrganizationId?: string },
    memberId: string,
  ) {
    const organization = await this.getActiveOrganization(session);
    await this.assertNotRemovingLastFullAccessMember(
      organization.id,
      organization.kind,
      memberId,
    );
    return this.authService.api.removeMember({
      headers,
      body: { organizationId: organization.id, memberIdOrEmail: memberId },
    });
  }

  private async assertNotRemovingLastFullAccessMember(
    organizationId: string,
    organizationKind: string,
    memberId: string,
    newRole?: string,
  ): Promise<void> {
    if (organizationKind !== 'instructor') return;

    const member = await this.database.query.member.findFirst({
      where: eq(schema.member.id, memberId),
    });
    if (!member) return;

    const currentRoles = member.role.split(',').map((r) => r.trim());
    const isCurrentlyFullAccess = currentRoles.includes(
      INSTRUCTOR_FULL_ACCESS_ROLE,
    );
    if (!isCurrentlyFullAccess) return;

    const stillFullAccess =
      newRole !== undefined &&
      newRole
        .split(',')
        .map((r) => r.trim())
        .includes(INSTRUCTOR_FULL_ACCESS_ROLE);
    if (stillFullAccess) return;

    const [{ value: fullAccessCount }] = await this.database
      .select({ value: count() })
      .from(schema.member)
      .where(
        and(
          eq(schema.member.organizationId, organizationId),
          eq(schema.member.role, INSTRUCTOR_FULL_ACCESS_ROLE),
        ),
      );

    if (fullAccessCount <= 1) {
      throw new ForbiddenException(
        'Cannot remove or demote the last owner of this organization',
      );
    }
  }

  async listRoles(
    headers: Headers,
    session: { activeOrganizationId?: string },
  ) {
    const organization = await this.getActiveOrganization(session);
    const dynamicRoles = (await this.authService.api.listOrgRoles({
      headers,
      query: { organizationId: organization.id },
    })) as Array<{ role: string; [key: string]: unknown }>;

    const staticRoles = Object.entries(
      STATIC_ROLES_BY_KIND[organization.kind] ?? {},
    ).map(([role, definition]) => ({
      id: `built-in:${role}`,
      organizationId: organization.id,
      role,
      permission: definition.statements,
      createdAt: organization.createdAt,
      updatedAt: null,
    }));

    return [...staticRoles, ...dynamicRoles];
  }

  async createRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    name: string,
    permission: Record<string, string[]>,
  ) {
    const organization = await this.getActiveOrganization(session);
    return this.authService.api.createOrgRole({
      headers,
      body: { organizationId: organization.id, role: name, permission },
    });
  }

  async updateRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    roleId: string,
    permission: Record<string, string[]>,
  ) {
    const organization = await this.getActiveOrganization(session);
    return this.authService.api.updateOrgRole({
      headers,
      body: { organizationId: organization.id, roleId, data: { permission } },
    });
  }

  async deleteRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    roleId: string,
  ) {
    const organization = await this.getActiveOrganization(session);
    return this.authService.api.deleteOrgRole({
      headers,
      body: { organizationId: organization.id, roleId },
    });
  }

  async inviteMember(
    headers: Headers,
    session: { activeOrganizationId?: string },
    email: string,
    role = 'member',
  ) {
    const organization = await this.getActiveOrganization(session);
    return this.authService.api.createInvitation({
      headers,
      body: { organizationId: organization.id, email, role },
    });
  }

  async listInvitations(
    headers: Headers,
    session: { activeOrganizationId?: string },
  ) {
    const organization = await this.getActiveOrganization(session);
    return this.authService.api.listInvitations({
      headers,
      query: { organizationId: organization.id },
    });
  }

  async acceptInvitation(headers: Headers, invitationId: string) {
    return this.authService.api.acceptInvitation({
      headers,
      body: { invitationId },
    });
  }

  async cancelInvitation(headers: Headers, invitationId: string) {
    return this.authService.api.cancelInvitation({
      headers,
      body: { invitationId },
    });
  }
}
