import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AfterCreate,
  BeforeCreate,
  BeforeUpdate,
  DatabaseHook,
} from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';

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
  async afterUserCreate(user: HookUser) {
    this.eventEmitter.emit('user.signed_up', {
      userId: user.id,
      name: user.name,
      role: user.role,
    });

    if (user.accountType === 'instructor') {
      await this.createInstructorOrganization(user);
    }
  }

  @BeforeCreate('session')
  async beforeSessionCreate(session: HookSession) {
    let firstMembership = await this.database.query.member.findFirst({
      where: eq(schema.member.userId, session.userId),
    });

    if (!firstMembership) {
      const user = await this.database.query.user.findFirst({
        where: eq(schema.user.id, session.userId),
        columns: { id: true, name: true, accountType: true },
      });
      if (user?.accountType === 'instructor') {
        firstMembership = await this.createInstructorOrganization(user);
      }
    }

    const organization = firstMembership
      ? await this.database.query.organization.findFirst({
          where: eq(schema.organization.id, firstMembership.organizationId),
          columns: { kind: true },
        })
      : null;

    return {
      data: {
        ...session,
        activeOrganizationId: firstMembership?.organizationId,
        activeOrganizationKind: organization?.kind,
      },
    };
  }

  @BeforeUpdate('session')
  async beforeSessionUpdate(sessionUpdate: HookSession) {
    const activeOrganizationId = sessionUpdate.activeOrganizationId as
      | string
      | undefined;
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

  private async createInstructorOrganization(user: {
    id: string;
    name: string;
  }) {
    const existing = await this.database.query.member.findFirst({
      where: eq(schema.member.userId, user.id),
    });
    if (existing) {
      return existing;
    }

    try {
      const [createdOrganization] = await this.database
        .insert(schema.organization)
        .values({
          id: randomUUID(),
          name: `${user.name}'s Organization`,
          slug: `instructor-${user.id}`,
          kind: 'instructor',
        })
        .returning();

      const [membership] = await this.database
        .insert(schema.member)
        .values({
          id: randomUUID(),
          organizationId: createdOrganization.id,
          userId: user.id,
          role: 'member',
        })
        .returning();

      return membership;
    } catch (error) {
      const membership = await this.database.query.member.findFirst({
        where: eq(schema.member.userId, user.id),
      });
      if (membership) {
        return membership;
      }
      throw error;
    }
  }
}
