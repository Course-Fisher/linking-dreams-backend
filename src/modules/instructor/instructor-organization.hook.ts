import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AfterCreate,
  BeforeCreate,
  BeforeUpdate,
  DatabaseHook,
} from '@thallesp/nestjs-better-auth';
import { asc, eq, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

interface HookUser {
  id: string;
  name: string;
  role?: string;
  accountType?: string;
}

interface HookSession {
  userId: string;
  activeOrganizationId?: string | null;
  [key: string]: unknown;
}

@DatabaseHook()
@Injectable()
export class InstructorOrganizationHook {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly eventEmitter: EventEmitter2,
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
  async beforeSessionCreate(session: HookSession) {
    const picked = await this.pickActiveMembership(session.userId);

    return {
      data: {
        ...session,
        activeOrganizationId: picked?.organizationId,
        activeOrganizationKind: picked?.kind,
      },
    };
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
      .where(eq(schema.member.userId, userId))
      .orderBy(
        sql`CASE WHEN ${schema.organization.kind} = 'platform' THEN 0 ELSE 1 END`,
        asc(schema.member.createdAt),
      )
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
