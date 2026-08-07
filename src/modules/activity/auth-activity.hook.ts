import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AfterCreate,
  AfterDelete,
  AfterUpdate,
  DatabaseHook,
} from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { ActivityService } from './activity.service';

interface HookSession {
  userId?: string;
  activeOrganizationId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  [key: string]: unknown;
}

interface HookAccount {
  userId?: string;
  providerId?: string;
  [key: string]: unknown;
}

@DatabaseHook()
@Injectable()
export class AuthActivityHook {
  private readonly logger = new Logger(AuthActivityHook.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly activityService: ActivityService,
  ) {}

  @AfterCreate('session')
  async afterSessionCreate(session: HookSession) {
    await this.record(session, 'sign_in', 'POST', '/api/auth/sign-in');
  }

  @AfterDelete('session')
  async afterSessionDelete(session: HookSession) {
    await this.record(session, 'sign_out', 'POST', '/api/auth/sign-out');
  }

  @AfterUpdate('account')
  async afterAccountUpdate(account: HookAccount) {
    if (account.providerId !== 'credential') return;
    await this.record(
      { userId: account.userId },
      'password_changed',
      'POST',
      '/api/auth/change-password',
    );
  }

  private async record(
    source: HookSession,
    action: string,
    method: string,
    path: string,
  ): Promise<void> {
    const userId = source.userId;
    if (!userId) return;

    try {
      const organizationId =
        source.activeOrganizationId ?? (await this.resolveOrganization(userId));
      if (!organizationId) return;

      const actor = await this.database.query.user.findFirst({
        where: eq(schema.user.id, userId),
        columns: { name: true, email: true },
      });

      await this.activityService.record({
        organizationId,
        actorId: userId,
        actorName: actor?.name,
        actorEmail: actor?.email,
        actorRole: await this.activityService.roleAtTheTime(
          organizationId,
          userId,
        ),
        resource: 'auth',
        action,
        isSecurityEvent: true,
        method,
        path,
        statusCode: 200,
        ipAddress: source.ipAddress ?? undefined,
        userAgent: source.userAgent ?? undefined,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to record auth activity (${action})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async resolveOrganization(userId: string): Promise<string | null> {
    const member = await this.database.query.member.findFirst({
      where: eq(schema.member.userId, userId),
      columns: { organizationId: true },
    });
    return member?.organizationId ?? null;
  }
}
