import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { EmailService } from '@email/email.service';

@Injectable()
export class InstructorListener {
  private readonly logger = new Logger(InstructorListener.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  @OnEvent('instructor.profile.approved')
  async handleProfileApproved(payload: {
    userId: string;
    profileId: number;
    email: string;
    name: string;
  }) {
    await this.tryUpgradeToOwner(payload);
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
    await this.sendRejectionEmail(payload);
  }

  private async sendApprovalEmail(payload: { email: string; name: string }) {
    const dashboardUrl = this.config.get<string>('DASHBOARD_URL', '');
    const subject =
      'Welcome to Linking Dreams, Your Instructor Profile is Approved!';
    const html = `
      <p>Hi ${payload.name},</p>
      <p>Congratulations! Your instructor profile has been approved.</p>
      <p>You can now access your instructor dashboard and start creating courses:</p>
      <p><a href="${dashboardUrl}/instructor">${dashboardUrl}/instructor</a></p>
      <p>We're excited to have you on board.</p>
      <p>Best regards,<br/>Linking Dreams Team</p>
    `;

    await this.email.send(payload.email, subject, html);
  }

  private async sendRejectionEmail(payload: {
    email: string;
    name: string;
    reason: string;
  }) {
    const dashboardUrl = this.config.get<string>('DASHBOARD_URL', '');
    const subject = 'Update Needed, Your Instructor Profile Requires Changes';
    const html = `
      <p>Hi ${payload.name},</p>
      <p>Thank you for your interest in becoming an instructor on Linking Dreams. After reviewing your application, we were unable to approve it at this time.</p>
      <p><strong>Reason:</strong> ${payload.reason}</p>
      <p>You can update and resubmit your profile for re-review:</p>
      <p><a href="${dashboardUrl}/instructor/onboarding">${dashboardUrl}/instructor/onboarding</a></p>
      <p>If you have any questions, feel free to reach out to our support team.</p>
      <p>Best regards,<br/>Linking Dreams Team</p>
    `;

    await this.email.send(payload.email, subject, html);
  }

  private async tryUpgradeToOwner(payload: {
    userId: string;
    profileId: number;
  }) {
    try {
      const profile = await this.database.query.instructorProfiles.findFirst({
        where: eq(schema.instructorProfiles.id, payload.profileId),
      });
      if (!profile || profile.verificationStatus !== 'approved') {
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
