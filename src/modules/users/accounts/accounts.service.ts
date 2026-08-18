import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthService, type UserSession } from '@thallesp/nestjs-better-auth';
import { and, count, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { PLATFORM_ORG_SLUG } from '@config/auth';
import { MemberScopeService } from '@shared/member-scope.service';

export type AccountAudience = 'student' | 'instructor' | 'member';

interface AuthContext {
  internalAdapter: {
    listSessions: (userId: string) => Promise<AccountSession[]>;
    deleteUserSessions: (userId: string) => Promise<unknown>;
    updatePassword: (
      userId: string,
      hashedPassword: string,
    ) => Promise<unknown>;
    updateUser: (
      userId: string,
      data: Record<string, unknown>,
    ) => Promise<unknown>;
    deleteUser: (userId: string) => Promise<unknown>;
  };
  password: { hash: (password: string) => Promise<string> };
}

export interface AccountSession {
  id: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  expiresAt: string | Date;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AccountsService {
  constructor(
    private readonly authService: AuthService<{
      api: unknown;
      $context: Promise<AuthContext>;
    }>,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly memberScope: MemberScopeService,
  ) {}

  private context(): Promise<AuthContext> {
    return this.authService.instance.$context;
  }

  async listSessions(
    session: UserSession,
    userId: string,
    audience: AccountAudience,
  ) {
    await this.assertActionable(session, userId, audience);
    const context = await this.context();
    const sessions = await context.internalAdapter.listSessions(userId);
    const now = Date.now();
    return {
      sessions: sessions.filter(
        (row) => new Date(row.expiresAt).getTime() > now,
      ),
    };
  }

  async setPassword(
    session: UserSession,
    userId: string,
    audience: AccountAudience,
    newPassword: string,
  ) {
    await this.assertActionable(session, userId, audience);
    const context = await this.context();

    const hashed = await context.password.hash(newPassword);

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

    if (!credential) {
      throw new ConflictException(
        'This account signs in with a social provider and has no password to reset.',
      );
    }

    await context.internalAdapter.updatePassword(userId, hashed);
    await context.internalAdapter.deleteUserSessions(userId);
    return { success: true };
  }

  async setBanned(
    session: UserSession,
    userId: string,
    audience: AccountAudience,
    banned: boolean,
    options?: { reason?: string; expiresInDays?: number },
  ) {
    await this.assertActionable(session, userId, audience);
    const context = await this.context();

    if (!banned) {
      await context.internalAdapter.updateUser(userId, {
        banned: false,
        banReason: null,
        banExpires: null,
      });
      return { success: true };
    }

    await context.internalAdapter.updateUser(userId, {
      banned: true,
      banReason: options?.reason ?? null,
      banExpires: options?.expiresInDays
        ? new Date(Date.now() + options.expiresInDays * 24 * 60 * 60 * 1000)
        : null,
    });
    await context.internalAdapter.deleteUserSessions(userId);
    return { success: true };
  }

  async setMemberBanned(userId: string, banned: boolean) {
    const context = await this.context();
    await context.internalAdapter.updateUser(userId, {
      banned,
      banReason: null,
      banExpires: null,
    });
    if (banned) await context.internalAdapter.deleteUserSessions(userId);
    return { success: true };
  }

  async revokeSessions(
    session: UserSession,
    userId: string,
    audience: AccountAudience,
  ) {
    await this.assertActionable(session, userId, audience);
    const context = await this.context();
    await context.internalAdapter.deleteUserSessions(userId);
    return { success: true };
  }

  async deleteAccount(
    session: UserSession,
    userId: string,
    audience: AccountAudience,
  ) {
    await this.assertActionable(session, userId, audience);

    const [{ value: transactionCount }] = await this.database
      .select({ value: count() })
      .from(schema.transactions)
      .where(eq(schema.transactions.studentId, userId));

    const [{ value: enrollmentCount }] = await this.database
      .select({ value: count() })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.studentId, userId));

    if (transactionCount > 0 || enrollmentCount > 0) {
      throw new ConflictException(
        'This account has enrolment or payment history, which would be deleted with it. Block the account instead.',
      );
    }

    if (audience === 'instructor') {
      const [{ value: courseCount }] = await this.database
        .select({ value: count() })
        .from(schema.courses)
        .where(eq(schema.courses.teacherId, userId));

      if (courseCount > 0) {
        throw new ConflictException(
          'This instructor still owns courses, which would be deleted with the account. Reassign or remove them first, or block the account instead.',
        );
      }
    }

    const context = await this.context();
    await context.internalAdapter.deleteUser(userId);
    return { success: true };
  }

  private async assertActionable(
    session: UserSession,
    userId: string,
    audience: AccountAudience,
  ): Promise<void> {
    if (userId === session.user.id) {
      throw new BadRequestException(
        'You cannot run account actions on your own account',
      );
    }

    const target = await this.database.query.user.findFirst({
      where: eq(schema.user.id, userId),
      columns: { id: true, accountType: true },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const platformRoles = await this.platformRolesOf(userId);
    if (platformRoles.includes('owner')) {
      throw new ForbiddenException(
        'A platform owner’s account cannot be administered from here',
      );
    }

    this.assertAudience(audience, {
      accountType: target.accountType,
      isPlatformMember: platformRoles.length > 0,
    });

    if (audience === 'student') {
      await this.assertStudentInScope(session, userId);
    }
  }

  private async platformRolesOf(userId: string): Promise<string[]> {
    const rows = await this.database
      .select({ role: schema.member.role })
      .from(schema.member)
      .innerJoin(
        schema.organization,
        eq(schema.member.organizationId, schema.organization.id),
      )
      .where(
        and(
          eq(schema.member.userId, userId),
          eq(schema.organization.slug, PLATFORM_ORG_SLUG),
        ),
      );

    return rows.flatMap((row) => row.role.split(','));
  }

  private assertAudience(
    audience: AccountAudience,
    target: { accountType: string | null; isPlatformMember: boolean },
  ): void {
    const mismatch = new ForbiddenException(
      'This account is not managed by that part of the dashboard',
    );

    if (audience === 'member') {
      if (!target.isPlatformMember) throw mismatch;
      return;
    }

    if (target.isPlatformMember) throw mismatch;

    if (audience === 'instructor') {
      if (target.accountType !== 'instructor') throw mismatch;
      return;
    }

    if (target.accountType === 'instructor') throw mismatch;
  }

  private async assertStudentInScope(
    session: UserSession,
    userId: string,
  ): Promise<void> {
    const condition = await this.memberScope.courseCondition(session);
    const scopedStudentIds = this.memberScope.studentIdsWhere(condition);
    if (!scopedStudentIds) return;

    const [row] = await this.database
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(
        and(
          eq(schema.user.id, userId),
          inArray(schema.user.id, scopedStudentIds),
        ),
      );

    if (!row) {
      throw new ForbiddenException('This student is outside your scope');
    }
  }
}
