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
import { AuthService, UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, ilike, inArray, ne, or, type SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  memberRole,
  ownerRole,
  PLATFORM_ORG_NAME,
  PLATFORM_ORG_SLUG,
  statement,
} from '@config/auth';
import { MemberScopeService } from '@shared/member-scope.service';
import { ActivityService } from '@modules/activity/activity.service';
import { AccountsService } from '@modules/users/accounts/accounts.service';
import { paginate } from '@utils/pagination.util';
import { RoleScopeDto } from './dto/role-scope.dto';
import {
  ScopeCategoryOptionsQueryDto,
  ScopeCourseOptionsQueryDto,
  ScopeInstructorOptionsQueryDto,
} from './dto/scope-options-query.dto';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberProfileDto } from './dto/update-member-profile.dto';
import { InviteMemberDto } from './dto/invite-member.dto';

const STATIC_ROLES_BY_KIND: Record<
  string,
  Record<string, { statements: Record<string, readonly string[]> }>
> = {
  platform: { owner: ownerRole, member: memberRole },
};

export const SCOPE_AWARE_RESOURCES = [
  'courses',
  'enrollments',
  'transactions',
  'reviews',
  'students',
  'categories',
  'announcements',
  'forums',
  'coupons',
  'refunds',
  'finance',
  'finance_daybook',
  'finance_ledger',
  'module_offers',
  'dashboard',
] as const;

function pageArgs(query: { page?: number; limit?: number }) {
  return { page: query.page ?? 1, limit: query.limit ?? 20 };
}

function groupScope(
  rows: Array<{
    categoryId: number | null;
    courseId: number | null;
    instructorId: string | null;
  }>,
): { categoryIds: number[]; courseIds: number[]; instructorIds: string[] } {
  const scope = {
    categoryIds: [] as number[],
    courseIds: [] as number[],
    instructorIds: [] as string[],
  };
  for (const row of rows) {
    if (row.categoryId !== null) scope.categoryIds.push(row.categoryId);
    if (row.courseId !== null) scope.courseIds.push(row.courseId);
    if (row.instructorId !== null) scope.instructorIds.push(row.instructorId);
  }
  return scope;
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
    'activity',
  ],
};

interface StaffAuthContext {
  internalAdapter: {
    deleteUserSessions: (userId: string) => Promise<unknown>;
    updatePassword: (userId: string, hashed: string) => Promise<unknown>;
    linkAccount: (account: {
      userId: string;
      accountId: string;
      providerId: string;
      password: string;
    }) => Promise<unknown>;
  };
  password: { hash: (password: string) => Promise<string> };
}

interface OrganizationApi {
  listMembers: (args: {
    headers: Headers;
    query: { organizationId: string };
  }) => Promise<{ members: Array<{ id: string; userId: string }> }>;
  addMember: (args: {
    headers: Headers;
    body: { organizationId: string; userId: string; role: string };
  }) => Promise<{ id: string }>;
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

// better-auth stores custom role names in lower case and matches member roles exactly.
function normaliseRoleNames(role: string): string {
  return role
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name.length > 0)
    .join(',');
}

@Injectable()
export class OrganizationService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrganizationService.name);

  constructor(
    private readonly authService: AuthService<{
      api: OrganizationApi;
      $context: Promise<StaffAuthContext>;
    }>,
    private readonly configService: ConfigService,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly memberScope: MemberScopeService,
    private readonly activityService: ActivityService,
    private readonly accountsService: AccountsService,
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

  async getPlatformUserIdsWithPermission(
    resource: string,
    action: string,
  ): Promise<string[]> {
    const rows = await this.database
      .select({
        userId: schema.member.userId,
        role: schema.member.role,
        organizationId: schema.organization.id,
      })
      .from(schema.member)
      .innerJoin(
        schema.organization,
        eq(schema.member.organizationId, schema.organization.id),
      )
      .where(eq(schema.organization.slug, PLATFORM_ORG_SLUG));
    if (rows.length === 0) return [];

    const dynamicRoles = await this.database.query.organizationRole.findMany({
      where: eq(schema.organizationRole.organizationId, rows[0].organizationId),
    });

    return rows
      .filter((row) =>
        this.grantedPermissions(
          this.parseRoleNames(row.role),
          'platform',
          dynamicRoles,
        )[resource]?.has(action),
      )
      .map((row) => row.userId);
  }

  async getPlatformUserIdsWithPermissionForCourse(
    resource: string,
    action: string,
    courseId: number,
  ): Promise<string[]> {
    const userIds = await this.getPlatformUserIdsWithPermission(
      resource,
      action,
    );
    if (userIds.length === 0) return [];

    const organization = await this.database.query.organization.findFirst({
      where: eq(schema.organization.slug, PLATFORM_ORG_SLUG),
      columns: { id: true },
    });
    if (!organization) return [];

    const inScope = await Promise.all(
      userIds.map((userId) =>
        this.memberScope.isCourseInMemberScope(
          organization.id,
          userId,
          courseId,
        ),
      ),
    );
    return userIds.filter((_, index) => inScope[index]);
  }

  private parseRoleNames(role: string): string[] {
    return role
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
  }

  private grantedPermissions(
    roleNames: string[],
    organizationKind: string,
    dynamicRoles: { role: string; permission: string }[],
  ): Record<string, Set<string>> {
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

    for (const row of dynamicRoles) {
      if (!roleNames.includes(row.role)) continue;
      try {
        add(JSON.parse(row.permission) as Record<string, string[]>);
      } catch {
        this.logger.warn(`Unparseable permission on role ${row.role}`);
      }
    }

    return granted;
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

    for (const admin of adminsWithoutMembership) {
      if (admin.username) continue;
      await this.seedUsernameFromEmail(admin.id, admin.email);
    }
  }

  private async seedUsernameFromEmail(userId: string, email: string) {
    const base =
      email
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9_.]/g, '.')
        .replace(/^\.+|\.+$/g, '')
        .slice(0, 24) || 'admin';

    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = attempt === 0 ? base : `${base}${attempt + 1}`;
      const taken = await this.database.query.user.findFirst({
        where: eq(schema.user.username, candidate),
        columns: { id: true },
      });
      if (taken) continue;

      await this.database
        .update(schema.user)
        .set({ username: candidate, displayUsername: candidate })
        .where(eq(schema.user.id, userId));
      this.logger.log(`Seeded username "${candidate}" for ${email}`);
      return;
    }

    this.logger.warn(
      `Could not seed a username for ${email}, set one from the dashboard.`,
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
      scopeAwareResources: SCOPE_AWARE_RESOURCES,
      scope: await this.memberScope.summaryForMember(
        organization.id,
        session.userId,
      ),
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

    const dynamicRoles = await this.database.query.organizationRole.findMany({
      where: eq(schema.organizationRole.organizationId, organizationId),
    });
    const granted = this.grantedPermissions(
      this.parseRoleNames(member.role),
      organizationKind,
      dynamicRoles,
    );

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
      columns: { id: true },
      with: {
        user: {
          columns: { banned: true, username: true, displayUsername: true },
        },
      },
    });
    const byId = new Map(profiles.map((profile) => [profile.id, profile]));

    return {
      ...result,
      members: result.members.map((member) => {
        const profile = byId.get((member as { id?: string }).id ?? '');
        return {
          ...member,
          suspended: profile?.user?.banned ?? false,
          username:
            profile?.user?.displayUsername ?? profile?.user?.username ?? null,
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

    if (dto.name !== undefined) {
      await this.database
        .update(schema.user)
        .set({ name: dto.name })
        .where(eq(schema.user.id, target.userId));
    }

    if (dto.username !== undefined) {
      await this.writeUsername(target.userId, dto.username);
    }

    if (dto.role !== undefined && dto.role !== target.role) {
      await this.updateMemberRole(headers, session, memberId, dto.role);
    }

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

    await this.accountsService.setMemberBanned(target.userId, suspended);

    return { success: true };
  }

  private async writeRoleScope(
    organizationId: string,
    role: string,
    scope: Required<RoleScopeDto>,
  ): Promise<void> {
    const rows = [
      ...scope.categoryIds.map((categoryId) => ({
        scopeType: 'category',
        categoryId,
      })),
      ...scope.instructorIds.map((instructorId) => ({
        scopeType: 'instructor',
        instructorId,
      })),
      ...scope.courseIds.map((courseId) => ({
        scopeType: 'course',
        courseId,
      })),
    ];

    await this.database.transaction(async (tx) => {
      await tx
        .delete(schema.roleScope)
        .where(
          and(
            eq(schema.roleScope.organizationId, organizationId),
            eq(schema.roleScope.role, role),
          ),
        );

      if (rows.length === 0) return;

      await tx.insert(schema.roleScope).values(
        rows.map((row) => ({
          id: randomUUID(),
          organizationId,
          role,
          ...row,
        })),
      );
    });
  }

  private async writeUsername(
    userId: string,
    rawUsername: string,
  ): Promise<void> {
    const normalized = rawUsername.toLowerCase();

    const taken = await this.database.query.user.findFirst({
      where: and(
        eq(schema.user.username, normalized),
        ne(schema.user.id, userId),
      ),
      columns: { id: true },
    });
    if (taken) {
      throw new BadRequestException(
        `The username "${rawUsername}" is already taken.`,
      );
    }

    await this.database
      .update(schema.user)
      .set({ username: normalized, displayUsername: rawUsername })
      .where(eq(schema.user.id, userId));
  }

  async createMember(
    headers: Headers,
    session: { activeOrganizationId?: string },
    dto: CreateMemberDto,
  ) {
    const organization = await this.getActiveOrganization(session);

    const username = dto.username.toLowerCase();
    const email = `${username}@team.coursefisher.local`;

    const existing = await this.database.query.user.findFirst({
      where: or(
        eq(schema.user.username, username),
        eq(schema.user.email, email),
      ),
      columns: { id: true, email: true },
    });

    let userId: string;
    if (existing) {
      const reusable =
        existing.email === email &&
        !(await this.database.query.member.findFirst({
          where: eq(schema.member.userId, existing.id),
          columns: { id: true },
        }));
      if (!reusable) {
        throw new BadRequestException(
          `The username "${dto.username}" is already taken.`,
        );
      }
      userId = existing.id;
      await this.reactivateStaffUser(userId, dto.name, dto.password);
    } else {
      const { user } = await this.authService.api.createUser({
        body: {
          email,
          password: dto.password,
          name: dto.name,
          data: { emailVerified: true },
        },
      });
      userId = user.id;
    }

    await this.writeUsername(userId, dto.username);

    const member = await this.authService.api.addMember({
      headers,
      body: {
        organizationId: organization.id,
        userId,
        role: normaliseRoleNames(dto.role ?? 'member'),
      },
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
    return this.authService.api.updateMemberRole({
      headers,
      body: {
        organizationId: organization.id,
        memberId,
        role: normaliseRoleNames(role),
      },
    });
  }

  async removeMember(
    headers: Headers,
    session: { activeOrganizationId?: string },
    memberId: string,
  ) {
    const organization = await this.getActiveOrganization(session);
    const target = await this.database.query.member.findFirst({
      where: and(
        eq(schema.member.id, memberId),
        eq(schema.member.organizationId, organization.id),
      ),
      columns: { userId: true },
    });
    const removed = await this.authService.api.removeMember({
      headers,
      body: { organizationId: organization.id, memberIdOrEmail: memberId },
    });
    const userId = target?.userId;
    if (userId) {
      const context = await this.authService.instance.$context;
      await context.internalAdapter.deleteUserSessions(userId);
    }
    return removed;
  }

  private async reactivateStaffUser(
    userId: string,
    name: string,
    password: string,
  ) {
    const context = await this.authService.instance.$context;
    const hashed = await context.password.hash(password);
    const [credential] = await this.database
      .select({ id: schema.account.id })
      .from(schema.account)
      .where(
        and(
          eq(schema.account.userId, userId),
          eq(schema.account.providerId, 'credential'),
        ),
      )
      .limit(1);
    if (credential) {
      await context.internalAdapter.updatePassword(userId, hashed);
    } else {
      await context.internalAdapter.linkAccount({
        userId,
        accountId: userId,
        providerId: 'credential',
        password: hashed,
      });
    }
    await this.database
      .update(schema.user)
      .set({ name, banned: false, banReason: null, banExpires: null })
      .where(eq(schema.user.id, userId));
    await context.internalAdapter.deleteUserSessions(userId);
  }

  async listScopeCategoryOptions(
    session: UserSession,
    query: ScopeCategoryOptionsQueryDto,
  ) {
    const { page, limit } = pageArgs(query);
    const callerCondition = await this.memberScope.courseCondition(session);

    const conditions: SQL[] = [];
    if (query.search?.trim()) {
      conditions.push(
        ilike(schema.categories.title, `%${query.search.trim()}%`),
      );
    }
    const reachable = this.memberScope.categoryIdsWhere(callerCondition);
    if (reachable) {
      conditions.push(inArray(schema.categories.id, reachable));
    }

    const rows = await this.database
      .select({ id: schema.categories.id, title: schema.categories.title })
      .from(schema.categories)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(schema.categories.title)
      .limit(limit + 1)
      .offset((page - 1) * limit);

    return paginate(rows, limit, page);
  }

  async listScopeInstructorOptions(
    session: UserSession,
    query: ScopeInstructorOptionsQueryDto,
  ) {
    const { page, limit } = pageArgs(query);
    const callerCondition = await this.memberScope.courseCondition(session);

    const conditions: SQL[] = [];
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      conditions.push(
        or(
          ilike(schema.user.name, term),
          ilike(schema.user.email, term),
        ) as SQL,
      );
    }

    const teachingConditions: SQL[] = [];
    if (query.categoryIds?.length) {
      teachingConditions.push(
        inArray(schema.courses.categoryId, query.categoryIds),
      );
    }
    if (callerCondition) teachingConditions.push(callerCondition);
    if (teachingConditions.length > 0) {
      conditions.push(
        inArray(
          schema.user.id,
          this.database
            .selectDistinct({ id: schema.courses.teacherId })
            .from(schema.courses)
            .where(and(...teachingConditions)),
        ),
      );
    } else {
      conditions.push(
        or(
          inArray(
            schema.user.id,
            this.database
              .selectDistinct({ id: schema.instructorProfiles.userId })
              .from(schema.instructorProfiles),
          ),
          inArray(
            schema.user.id,
            this.database
              .selectDistinct({ id: schema.courses.teacherId })
              .from(schema.courses),
          ),
        ) as SQL,
      );
    }

    const rows = await this.database
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
      })
      .from(schema.user)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(schema.user.name)
      .limit(limit + 1)
      .offset((page - 1) * limit);

    return paginate(rows, limit, page);
  }

  async listScopeCourseOptions(
    session: UserSession,
    query: ScopeCourseOptionsQueryDto,
  ) {
    const { page, limit } = pageArgs(query);
    const callerCondition = await this.memberScope.courseCondition(session);

    const conditions: SQL[] = [];
    if (query.search?.trim()) {
      conditions.push(ilike(schema.courses.title, `%${query.search.trim()}%`));
    }
    if (query.categoryIds?.length) {
      conditions.push(inArray(schema.courses.categoryId, query.categoryIds));
    }
    if (query.instructorIds?.length) {
      conditions.push(inArray(schema.courses.teacherId, query.instructorIds));
    }
    if (callerCondition) conditions.push(callerCondition);

    const rows = await this.database
      .select({
        id: schema.courses.id,
        title: schema.courses.title,
        categoryId: schema.courses.categoryId,
        teacherId: schema.courses.teacherId,
      })
      .from(schema.courses)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(schema.courses.title)
      .limit(limit + 1)
      .offset((page - 1) * limit);

    return paginate(rows, limit, page);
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
      scope: scopesByRole.has(role.role)
        ? groupScope(scopesByRole.get(role.role) ?? [])
        : null,
    }));
  }

  async createRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    name: string,
    permission: Record<string, string[]>,
    scope?: RoleScopeDto,
  ) {
    const organization = await this.getActiveOrganization(session);
    this.assertRolesAreManageable(organization.kind);
    const normalisedScope = scope ? await this.normaliseScope(scope) : null;
    const role = await this.authService.api.createOrgRole({
      headers,
      body: { organizationId: organization.id, role: name, permission },
    });
    if (normalisedScope) {
      try {
        await this.writeRoleScope(
          organization.id,
          name.toLowerCase(),
          normalisedScope,
        );
      } catch (error) {
        const created = await this.database.query.organizationRole.findFirst({
          where: and(
            eq(schema.organizationRole.organizationId, organization.id),
            eq(schema.organizationRole.role, name.toLowerCase()),
          ),
          columns: { id: true },
        });
        if (created) {
          await this.authService.api.deleteOrgRole({
            headers,
            body: { organizationId: organization.id, roleId: created.id },
          });
        }
        throw error;
      }
    }
    return role;
  }

  async updateRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    roleId: string,
    permission: Record<string, string[]>,
    scope?: RoleScopeDto,
  ) {
    const organization = await this.getActiveOrganization(session);
    this.assertRolesAreManageable(organization.kind);
    const normalisedScope = scope ? await this.normaliseScope(scope) : null;
    const result = await this.authService.api.updateOrgRole({
      headers,
      body: { organizationId: organization.id, roleId, data: { permission } },
    });

    if (normalisedScope) {
      const row = await this.database.query.organizationRole.findFirst({
        where: and(
          eq(schema.organizationRole.id, roleId),
          eq(schema.organizationRole.organizationId, organization.id),
        ),
        columns: { role: true },
      });
      if (row) {
        await this.writeRoleScope(organization.id, row.role, normalisedScope);
      }
    }

    return result;
  }

  async deleteRole(
    headers: Headers,
    session: { activeOrganizationId?: string },
    roleId: string,
  ) {
    const organization = await this.getActiveOrganization(session);
    this.assertRolesAreManageable(organization.kind);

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
        role: normaliseRoleNames(dto.role ?? 'member'),
      },
    });
  }

  private async normaliseScope(
    scope: RoleScopeDto,
  ): Promise<Required<RoleScopeDto>> {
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

    const cleaned = {
      categoryIds: ids(scope?.categoryIds),
      courseIds: ids(scope?.courseIds),
      instructorIds: strings(scope?.instructorIds),
    };

    await Promise.all([
      this.assertAllExist(
        cleaned.categoryIds,
        schema.categories.id,
        schema.categories,
        'categories',
      ),
      this.assertAllExist(
        cleaned.courseIds,
        schema.courses.id,
        schema.courses,
        'courses',
      ),
      this.assertAllExist(
        cleaned.instructorIds,
        schema.user.id,
        schema.user,
        'instructors',
      ),
    ]);

    await this.assertScopeHierarchy(cleaned);

    return cleaned;
  }

  private async assertScopeHierarchy(scope: {
    categoryIds: number[];
    courseIds: number[];
    instructorIds: string[];
  }): Promise<void> {
    if (scope.instructorIds.length > 0 && scope.categoryIds.length > 0) {
      const teaching = await this.database
        .selectDistinct({ id: schema.courses.teacherId })
        .from(schema.courses)
        .where(
          and(
            inArray(schema.courses.teacherId, scope.instructorIds),
            inArray(schema.courses.categoryId, scope.categoryIds),
          ),
        );
      if (teaching.length !== scope.instructorIds.length) {
        throw new BadRequestException(
          'Some selected instructors teach nothing in the selected categories',
        );
      }
    }

    if (
      scope.courseIds.length > 0 &&
      (scope.categoryIds.length > 0 || scope.instructorIds.length > 0)
    ) {
      const clauses: SQL[] = [inArray(schema.courses.id, scope.courseIds)];
      if (scope.categoryIds.length > 0) {
        clauses.push(inArray(schema.courses.categoryId, scope.categoryIds));
      }
      if (scope.instructorIds.length > 0) {
        clauses.push(inArray(schema.courses.teacherId, scope.instructorIds));
      }

      const matching = await this.database
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(and(...clauses));
      if (matching.length !== scope.courseIds.length) {
        throw new BadRequestException(
          'Some selected courses fall outside the selected categories or instructors',
        );
      }
    }
  }

  private assertRolesAreManageable(kind: string): void {
    if (kind !== 'platform') {
      throw new ForbiddenException(
        'Only the platform organization can define roles',
      );
    }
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
    const invitation = await this.database.query.invitation.findFirst({
      where: eq(schema.invitation.id, invitationId),
      columns: { organizationId: true, email: true, role: true },
    });

    const result = await this.authService.api.acceptInvitation({
      headers,
      body: { invitationId },
    });

    if (invitation) {
      const joined = await this.database.query.member.findFirst({
        where: and(
          eq(schema.member.organizationId, invitation.organizationId),
          inArray(
            schema.member.userId,
            this.database
              .select({ id: schema.user.id })
              .from(schema.user)
              .where(eq(schema.user.email, invitation.email)),
          ),
        ),
        columns: { id: true, userId: true, role: true },
        with: { user: { columns: { name: true, email: true } } },
      });

      if (joined) {
        await this.activityService.record({
          organizationId: invitation.organizationId,
          actorId: joined.userId,
          actorName: joined.user?.name,
          actorEmail: joined.user?.email,
          actorRole: joined.role,
          resource: 'invitations',
          action: 'accepted',
          entityId: joined.id,
          isSecurityEvent: true,
          method: 'POST',
          path: '/organization/invitations/accept',
          statusCode: 200,
          metadata: { invitationId, role: invitation.role },
        });
      }
    }

    return result;
  }

  async cancelInvitation(headers: Headers, invitationId: string) {
    return this.authService.api.cancelInvitation({
      headers,
      body: { invitationId },
    });
  }
}
