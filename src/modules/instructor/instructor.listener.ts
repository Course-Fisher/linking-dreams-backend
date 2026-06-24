import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';

@Injectable()
export class InstructorListener {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  @OnEvent('instructor.profile.approved')
  async handleProfileApproved(payload: { userId: string; profileId: number }) {
    const membership = await this.database.query.member.findFirst({
      where: eq(schema.member.userId, payload.userId),
    });

    if (membership) {
      await this.database
        .update(schema.member)
        .set({ role: 'instructor-owner' })
        .where(eq(schema.member.id, membership.id));

      await this.database
        .update(schema.instructorProfiles)
        .set({ organizationId: membership.organizationId })
        .where(eq(schema.instructorProfiles.id, payload.profileId));
      return;
    }

    const [organization] = await this.database
      .insert(schema.organization)
      .values({
        id: randomUUID(),
        name: `Instructor ${payload.profileId}`,
        slug: `instructor-${payload.profileId}`,
        kind: 'instructor',
      })
      .returning();

    await this.database.insert(schema.member).values({
      id: randomUUID(),
      organizationId: organization.id,
      userId: payload.userId,
      role: 'instructor-owner',
    });

    await this.database
      .update(schema.instructorProfiles)
      .set({ organizationId: organization.id })
      .where(eq(schema.instructorProfiles.id, payload.profileId));
  }
}
