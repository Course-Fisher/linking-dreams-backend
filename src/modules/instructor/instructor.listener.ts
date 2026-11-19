import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { and, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { InstructorEmailService } from '@email/instructor-emails';

@Injectable()
export class InstructorListener {
  private readonly logger = new Logger(InstructorListener.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly email: InstructorEmailService,
    private readonly config: ConfigService,
  ) {}

  @OnEvent('instructor.profile.approved')
  async handleProfileApproved(payload: {
    userId: string;
    profileId: number;
    email: string;
    name: string;
  }) {
    await this.tryUpgradeRole(payload);
    await this.sendApprovalEmail(payload);
  }

  @OnEvent('instructor.profile.rejected')
  async handleProfileRejected(payload: {
    userId: string;
    profileId: number;
    email: string;
    name: string;
    reason: string;
  }) {
    await this.tryDowngradeRole(payload);
    await this.sendRejectionEmail(payload);
  }

  private async sendApprovalEmail(payload: { email: string; name: string }) {
    await this.email.sendApproved(
      payload.email,
      payload.name,
      this.config.get<string>('DASHBOARD_URL', ''),
    );
  }

  private async sendRejectionEmail(payload: {
    email: string;
    name: string;
    reason: string;
  }) {
    await this.email.sendChangesRequested(
      payload.email,
      payload.name,
      payload.reason,
      this.config.get<string>('DASHBOARD_URL', ''),
    );
  }

  private async tryDowngradeRole(payload: {
    userId: string;
    profileId: number;
  }) {
    try {
      const profile = await this.database.query.instructorProfiles.findFirst({
        where: eq(schema.instructorProfiles.id, payload.profileId),
      });
      if (!profile || profile.verificationStatus === 'approved') {
        return;
      }

      await this.database
        .update(schema.user)
        .set({ role: 'user' })
        .where(
          and(
            eq(schema.user.id, payload.userId),
            eq(schema.user.role, 'instructor'),
          ),
        );
    } catch (error) {
      this.logger.error('Failed to handle instructor.profile.rejected', error);
    }
  }

  private async tryUpgradeRole(payload: { userId: string; profileId: number }) {
    try {
      const profile = await this.database.query.instructorProfiles.findFirst({
        where: eq(schema.instructorProfiles.id, payload.profileId),
      });
      if (!profile || profile.verificationStatus !== 'approved') {
        return;
      }

      await this.database
        .update(schema.user)
        .set({ role: 'instructor' })
        .where(eq(schema.user.id, payload.userId));
    } catch (error) {
      this.logger.error('Failed to handle instructor.profile.approved', error);
    }
  }
}
