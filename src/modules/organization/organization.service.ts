import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { and, count, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  instructorOwnerRole,
  memberRole,
  ownerRole,
  PLATFORM_ORG_NAME,
  PLATFORM_ORG_SLUG,
  statement,
} from '@config/auth';
import { ResourceScopeDto } from './dto/resource-scope.dto';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberProfileDto } from './dto/update-member-profile.dto';
import { InviteMemberDto } from './dto/invite-member.dto';

const INSTRUCTOR_FULL_ACCESS_ROLE = 'instructor-owner';

const STATIC_ROLES_BY_KIND: Record<
  string,
  Record<string, { statements: Record<string, readonly string[]> }>
> = {
  platform: { owner: ownerRole, member: memberRole },
  instructor: { 'instructor-owner': instructorOwnerRole, member: memberRole },
};

export const SCOPED_RESOURCES = [
  'courses',
  'enrollments',
  'transactions',
  'reviews',
] as const;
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
    'module_offers',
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
    'forums',
    'notifications',
    'settings',
  ],
  instructor: [
    'dashboard',
    'courses',
    'enrollments',
    'students',
    'transactions',
    'reviews',
    'forums',
    'announcements',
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
  }) => Promise<{ id: string }>;
  banUser: (args: {
    body: { userId: string; banReason?: string };
  }) => Promise<unknown>;
  unbanUser: (args: { body: { userId: string } }) => Promise<unknown>;
  createUser: (args: {
    body: {
      email: string;
      password: string;
      name: string;
      data?: Record<string, unknown>;
    };
  }) => Promise<{ user: { id: string } }>;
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
  }) => Promise<{ id: string }>;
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
  private readonly logger = new Logger(OrganizationService.name);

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
    session: { activeOrganizationId?: string; userId?: string },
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
      scopedResources: SCOPED_RESOURCES,
      resourceActions: hasFullAccess ? statement : {},
      permissions: await this.resolveCallerPermissions(
        session,
        organization.id,
        organization.kind,
      ),
    };
  }

  private async resolveCallerPermissions(
    session: { activeOrganizationId?: string; userId?: string },
    organizationId: string,
    organizationKind: string,
  ): Promise<Record<string, string[]>> {
    const member = await this.database.query.member.findFirst({
      where: and(
        eq(schema.member.organizationId, organizationId),
        eq(schema.member.userId, session.userId ?? ''),
      ),
    });
    if (!member) return {};

    const roleNames = member.role
      .split(',')
      .map((role) => role.trim())
      .filter((role) => role.length > 0);

    const granted: Record<string, Set<string>> = {};
    const add = (permission: Record<string, readonly string[]>) => {
      for (const [resource, actions] of Object.entries(permission)) {
        granted[resource] ??= new Set();
        for (const action of actions) granted[resource].add(action);
      }
    };

    const staticRoles = STATIC_ROLES_BY_KIND[organizationKind] ?? {};
    for (const roleName of roleNames) {
      const builtIn = staticRoles[roleName];
      if (builtIn) add(builtIn.statements);
    }

    const dynamicRoles = await this.database.query.organizationRole.findMany({
      where: eq(schema.organizationRole.organizationId, organizationId),
    });
    for (const row of dynamicRoles) {
      if (!roleNames.includes(row.role)) continue;
      try {
        const parsed = JSON.parse(row.permission) as Record<string, string[]>;
        add(parsed);
      } catch {
        this.logger.warn(`Unparseable permission on role ${row.role}`);
      }
    }

    return Object.fromEntries(
      Object.entries(granted).map(([resource, actions]) => [
        resource,
        [...actions],
      ]),
    );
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
      with: { user: { columns: { banned: true } } },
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
          suspended: profile?.user?.banned ?? false,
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

    await this.writeProfile(memberId, dto);

    return { success: true };
  }

  async setMemberSuspended(
    session: { activeOrganizationId?: string },
    memberId: string,
    suspended: boolean,
  ) {
    const organization = await this.getActiveOrganization(session);

    const target = await this.database.query.member.findFirst({
      where: and(
        eq(schema.member.id, memberId),
        eq(schema.member.organizationId, organization.id),
      ),
      columns: { userId: true, role: true },
    });
    if (!target) {
      throw new NotFoundException('Member not found in this organization');
    }

    if (suspended && target.role.split(',').includes('owner')) {
      throw new BadRequestException('An owner cannot be suspended');
    }

    if (suspended) {
      await this.authService.api.banUser({ body: { userId: target.userId } });
    } else {
      await this.authService.api.unbanUser({ body: { userId: target.userId } });
    }

    return { success: true };
  }

  private async writeProfile(
    memberId: string,
    profileFields: {
      designation?: string;
      department?: string;
      lineManagerId?: string | null;
    },
  ): Promise<void> {
    const profile: Record<string, string | null> = {};
    if (profileFields.designation !== undefined) {
      profile.designation = profileFields.designation;
    }
    if (profileFields.department !== undefined) {
      profile.department = profileFields.department;
    }
    if (profileFields.lineManagerId !== undefined) {
      profile.lineManagerId = profileFields.lineManagerId;
    }
    if (Object.keys(profile).length === 0) return;

    await this.database
      .update(schema.member)
      .set(profile)
      .where(eq(schema.member.id, memberId));
  }

  private async writeRoleScopes(
    organizationId: string,
    role: string,
    rawScopes: Record<string, ResourceScopeDto>,
  ): Promise<void> {
    this.assertScopableResources(Object.keys(rawScopes));
    const scopes = await this.normaliseScopes(rawScopes);

    await this.database.transaction(async (tx) => {
      for (const [resource, scope] of Object.entries(scopes)) {
        await tx
          .delete(schema.roleScope)
          .where(
            and(
              eq(schema.roleScope.organizationId, organizationId),
              eq(schema.roleScope.role, role),
              eq(schema.roleScope.resource, resource),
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

        await tx.insert(schema.roleScope).values(
          rows.map((row) => ({
            id: randomUUID(),
            organizationId,
            role,
            resource,
            ...row,
          })),
        );
      }
    });
  }

  async createMember(
    headers: Headers,
    session: { activeOrganizationId?: string },
    dto: CreateMemberDto,
  ) {
    const organization = await this.getActiveOrganization(session);

    if (dto.lineManagerId) {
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

    const existing = await this.database.query.user.findFirst({
      where: eq(schema.user.email, dto.email.toLowerCase()),
    });
    if (existing) {
      throw new BadRequestException(
        `An account already exists for ${dto.email}.`,
      );
    }

    const { user } = await this.authService.api.createUser({
      body: {
        email: dto.email,
        password: dto.password,
        name: dto.name,
        data: { emailVerified: true },
      },
    });

    const member = await this.authService.api.addMember({
      headers,
      body: {
        organizationId: organization.id,
        userId: user.id,
        role: dto.role ?? 'member',
      },
    });

    await this.writeProfile(member.id, {
      designation: dto.designation,
      department: dto.department,
      lineManagerId: dto.lineManagerId ?? null,
    });

    return member;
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

    const scopeRows = await this.database
      .select({
        role: schema.roleScope.role,
        resource: schema.roleScope.resource,
        categoryId: schema.roleScope.categoryId,
        courseId: schema.roleScope.courseId,
        instructorId: schema.roleScope.instructorId,
      })
      .from(schema.roleScope)
      .where(eq(schema.roleScope.organizationId, organization.id));

    const scopesByRole = new Map<string, typeof scopeRows>();
    for (const row of scopeRows) {
      const bucket = scopesByRole.get(row.role) ?? [];
      bucket.push(row);
      scopesByRole.set(row.role, bucket);
    }

    return [...staticRoles, ...dynamicRoles].map((role) => ({
      ...role,
      scopes: groupScopes(scopesByRole.get(role.role) ?? []),
    }));
  }

  async createRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    name: string,
    permission: Record<string, string[]>,
    scopes?: Record<string, ResourceScopeDto>,
  ) {
    const organization = await this.getActiveOrganization(session);
    const role = await this.authService.api.createOrgRole({
      headers,
      body: { organizationId: organization.id, role: name, permission },
    });
    if (scopes) {
      await this.writeRoleScopes(organization.id, name, scopes);
    }
    return role;
  }

  async updateRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    roleId: string,
    permission: Record<string, string[]>,
    scopes?: Record<string, ResourceScopeDto>,
  ) {
    const organization = await this.getActiveOrganization(session);
    const result = await this.authService.api.updateOrgRole({
      headers,
      body: { organizationId: organization.id, roleId, data: { permission } },
    });

    if (scopes) {
      const row = await this.database.query.organizationRole.findFirst({
        where: and(
          eq(schema.organizationRole.id, roleId),
          eq(schema.organizationRole.organizationId, organization.id),
        ),
        columns: { role: true },
      });
      if (row) await this.writeRoleScopes(organization.id, row.role, scopes);
    }

    return result;
  }

  async deleteRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    roleId: string,
  ) {
    const organization = await this.getActiveOrganization(session);

    const row = await this.database.query.organizationRole.findFirst({
      where: and(
        eq(schema.organizationRole.id, roleId),
        eq(schema.organizationRole.organizationId, organization.id),
      ),
      columns: { role: true },
    });
    if (row) {
      await this.database
        .delete(schema.roleScope)
        .where(
          and(
            eq(schema.roleScope.organizationId, organization.id),
            eq(schema.roleScope.role, row.role),
          ),
        );
    }

    return this.authService.api.deleteOrgRole({
      headers,
      body: { organizationId: organization.id, roleId },
    });
  }

  async inviteMember(
    headers: Headers,
    session: { activeOrganizationId?: string },
    dto: InviteMemberDto,
  ) {
    const organization = await this.getActiveOrganization(session);
    return this.authService.api.createInvitation({
      headers,
      body: {
        organizationId: organization.id,
        email: dto.email,
        role: dto.role ?? 'member',
      },
    });
  }

  private async normaliseScopes(
    scopes: Record<string, ResourceScopeDto>,
  ): Promise<Record<string, ResourceScopeDto>> {
    const ids = (values: unknown): number[] =>
      Array.isArray(values)
        ? [
            ...new Set(
              values
                .map((value) => Number(value))
                .filter((value) => Number.isInteger(value) && value > 0),
            ),
          ]
        : [];
    const strings = (values: unknown): string[] =>
      Array.isArray(values)
        ? [
            ...new Set(
              values.filter(
                (value): value is string =>
                  typeof value === 'string' && value.trim().length > 0,
              ),
            ),
          ]
        : [];

    const cleaned: Record<string, ResourceScopeDto> = {};
    const allCategoryIds = new Set<number>();
    const allCourseIds = new Set<number>();
    const allInstructorIds = new Set<string>();

    for (const [resource, scope] of Object.entries(scopes)) {
      const entry = {
        categoryIds: ids(scope?.categoryIds),
        courseIds: ids(scope?.courseIds),
        instructorIds: strings(scope?.instructorIds),
      };
      for (const id of entry.categoryIds) allCategoryIds.add(id);
      for (const id of entry.courseIds) allCourseIds.add(id);
      for (const id of entry.instructorIds) allInstructorIds.add(id);
      cleaned[resource] = entry;
    }

    await Promise.all([
      this.assertAllExist(
        [...allCategoryIds],
        schema.categories.id,
        schema.categories,
        'categories',
      ),
      this.assertAllExist(
        [...allCourseIds],
        schema.courses.id,
        schema.courses,
        'courses',
      ),
      this.assertAllExist(
        [...allInstructorIds],
        schema.user.id,
        schema.user,
        'instructors',
      ),
    ]);

    return cleaned;
  }

  private async assertAllExist<T extends number | string>(
    values: T[],
    column: PgColumn,
    table: PgTable,
    label: string,
  ): Promise<void> {
    if (values.length === 0) return;
    const rows = await this.database
      .select({ value: column })
      .from(table)
      .where(inArray(column, values));
    if (rows.length !== values.length) {
      throw new BadRequestException(`Unknown ${label} in scope selection`);
    }
  }

  private assertScopableResources(resources: string[]): void {
    for (const resource of resources) {
      if (!SCOPED_RESOURCES.includes(resource as ScopedResource)) {
        throw new BadRequestException(
          `Resource '${resource}' does not support course scoping`,
        );
      }
    }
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
