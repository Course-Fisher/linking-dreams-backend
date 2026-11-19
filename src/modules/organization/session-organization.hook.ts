import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AfterCreate,
  BeforeCreate,
  BeforeUpdate,
  DatabaseHook,
} from '@thallesp/nestjs-better-auth';
import { APIError } from 'better-auth';
import { and, asc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  clientAccessDenial,
  originOf,
  resolveClientType,
} from '../../config/client-access';
import { findAccountKind } from '../../config/client-access.queries';

interface HookUser {
  id: string;
  name: string;
  role?: string;
}

interface HookContext {
  path?: string;
  method?: string;
  headers?: Headers | null;
  request?: { method?: string; headers?: Headers | null } | null;
}

interface HookSession {
  userId: string;
  activeOrganizationId?: string | null;
  [key: string]: unknown;
}

@DatabaseHook()
@Injectable()
export class SessionOrganizationHook {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
    private readonly config: ConfigService,
  ) {}

  @AfterCreate('user')
  afterUserCreate(user: HookUser) {
    this.eventEmitter.emit('user.signed_up', {
      userId: user.id,
      name: user.name,
      role: user.role,
    });
  }

  @BeforeCreate('session')
  async beforeSessionCreate(
    session: HookSession,
    context?: HookContext | null,
  ) {
    await this.assertClientAllowed(session.userId, context);

    const picked = await this.pickActiveMembership(session.userId);

    return {
      data: {
        ...session,
        activeOrganizationId: picked?.organizationId,
        activeOrganizationKind: picked?.kind,
      },
    };
  }

  private async assertClientAllowed(
    userId: string,
    context?: HookContext | null,
  ) {
    if (!context || context.path?.startsWith('/admin/impersonate')) return;

    const dashboardOrigin = originOf(
      this.config.getOrThrow<string>('DASHBOARD_URL'),
    );
    const client = resolveClientType({
      headers: context.headers ?? context.request?.headers,
      method: context.method ?? context.request?.method,
      dashboardOrigins: dashboardOrigin ? [dashboardOrigin] : [],
    });
    const kind = await findAccountKind(this.database, { id: userId });
    if (!kind) return;

    const denial = clientAccessDenial(client, kind, {
      requireClientType:
        this.config.get<string>('AUTH_REQUIRE_CLIENT_TYPE') === 'true',
    });
    if (denial) throw new APIError('FORBIDDEN', denial);
  }

  private async pickActiveMembership(
    userId: string,
  ): Promise<{ organizationId: string; kind: string } | null> {
    const [membership] = await this.database
      .select({
        organizationId: schema.member.organizationId,
        kind: schema.organization.kind,
      })
      .from(schema.member)
      .innerJoin(
        schema.organization,
        eq(schema.member.organizationId, schema.organization.id),
      )
      .where(
        and(
          eq(schema.member.userId, userId),
          eq(schema.organization.kind, 'platform'),
        ),
      )
      .orderBy(asc(schema.member.createdAt))
      .limit(1);

    return membership ?? null;
  }

  @BeforeUpdate('session')
  async beforeSessionUpdate(sessionUpdate: HookSession) {
    const activeOrganizationId = sessionUpdate.activeOrganizationId as
      string | undefined;
    if (!activeOrganizationId) {
      return { data: sessionUpdate };
    }

    const organization = await this.database.query.organization.findFirst({
      where: eq(schema.organization.id, activeOrganizationId),
      columns: { kind: true },
    });

    return {
      data: {
        ...sessionUpdate,
        activeOrganizationKind: organization?.kind,
      },
    };
  }
}
