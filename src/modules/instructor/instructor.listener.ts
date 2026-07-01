import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';

@Injectable()
export class InstructorListener {
  private readonly logger = new Logger(InstructorListener.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  @OnEvent('instructor.profile.approved')
  async handleProfileApproved(payload: { userId: string; profileId: number }) {
    await this.tryUpgradeToOwner(payload);
  }

  @OnEvent('instructor.finance.split-accepted')
  async handleSplitAccepted(payload: { userId: string; profileId: number }) {
    await this.tryUpgradeToOwner(payload);
  }

  private async tryUpgradeToOwner(payload: {
    userId: string;
    profileId: number;
  }) {
    try {
      const profile = await this.database.query.instructorProfiles.findFirst({
        where: eq(schema.instructorProfiles.id, payload.profileId),
      });
      if (
        !profile ||
        profile.verificationStatus !== 'approved' ||
        profile.splitPercentage === null
      ) {
        return;
      }

      const membership = await this.database.query.member.findFirst({
        where: eq(schema.member.userId, payload.userId),
      });

      await this.database.transaction(async (tx) => {
        if (membership) {
          await tx
            .update(schema.member)
            .set({ role: 'instructor-owner' })
            .where(eq(schema.member.id, membership.id));

          await tx
            .update(schema.instructorProfiles)
            .set({ organizationId: membership.organizationId })
            .where(eq(schema.instructorProfiles.id, payload.profileId));
          return;
        }

        const [organization] = await tx
          .insert(schema.organization)
          .values({
            id: randomUUID(),
            name: `Instructor ${payload.profileId}`,
            slug: `instructor-${payload.profileId}`,
            kind: 'instructor',
          })
          .returning();

        await tx.insert(schema.member).values({
          id: randomUUID(),
          organizationId: organization.id,
          userId: payload.userId,
          role: 'instructor-owner',
        });

        await tx
          .update(schema.instructorProfiles)
          .set({ organizationId: organization.id })
          .where(eq(schema.instructorProfiles.id, payload.profileId));
      });
    } catch (error) {
      this.logger.error('Failed to handle instructor.profile.approved', error);
    }
  }
}
