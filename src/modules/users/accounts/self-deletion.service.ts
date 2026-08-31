import { randomBytes, randomUUID } from 'node:crypto';

import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, count, eq, gt } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createElement } from 'react';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { EmailService } from '@email/email.service';
import { ActionEmail } from '@email/templates/action-email';

const TOKEN_TTL_MS = 60 * 60 * 1000;
const IDENTIFIER_PREFIX = 'delete-account:';

export interface DeletionResult {
  deleted: boolean;
  anonymized: boolean;
}

@Injectable()
export class SelfDeletionService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}

  async requestDeletion(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.database.query.user.findFirst({
      where: eq(schema.user.email, normalizedEmail),
      columns: { id: true, role: true, email: true },
    });

    if (!user || user.role !== 'user') {
      return;
    }

    const identifier = `${IDENTIFIER_PREFIX}${user.id}`;
    await this.database
      .delete(schema.verification)
      .where(eq(schema.verification.identifier, identifier));

    const token = randomBytes(32).toString('hex');
    await this.database.insert(schema.verification).values({
      id: randomUUID(),
      identifier,
      value: token,
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    });

    const dashboardUrl = this.config.getOrThrow<string>('DASHBOARD_URL');
    const confirmUrl = `${dashboardUrl}/delete-account/confirm?token=${token}`;
    const subject = 'Confirm deleting your Coursefisher account';
    await this.emailService.send(
      user.email,
      subject,
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call
      createElement(ActionEmail, {
        preview: subject,
        intro:
          'Click the button below to confirm you want to permanently delete your Coursefisher account. This link expires in an hour and can only be used once.',
        buttonLabel: 'Delete my account',
        url: confirmUrl,
        note: "If you didn't request this, ignore this email, your account is unaffected.",
      }),
    );
  }

  async confirmDeletion(token: string): Promise<DeletionResult> {
    const [verification] = await this.database
      .select()
      .from(schema.verification)
      .where(
        and(
          eq(schema.verification.value, token),
          gt(schema.verification.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (
      !verification ||
      !verification.identifier.startsWith(IDENTIFIER_PREFIX)
    ) {
      throw new BadRequestException(
        'This link is invalid or has expired. Request a new one.',
      );
    }

    await this.database
      .delete(schema.verification)
      .where(eq(schema.verification.id, verification.id));

    const userId = verification.identifier.slice(IDENTIFIER_PREFIX.length);
    const user = await this.database.query.user.findFirst({
      where: eq(schema.user.id, userId),
      columns: { id: true, role: true },
    });

    if (!user || user.role !== 'user') {
      throw new BadRequestException(
        'This link is invalid or has expired. Request a new one.',
      );
    }

    const [{ value: transactionCount }] = await this.database
      .select({ value: count() })
      .from(schema.transactions)
      .where(eq(schema.transactions.studentId, userId));
    const [{ value: enrollmentCount }] = await this.database
      .select({ value: count() })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.studentId, userId));

    if (transactionCount === 0 && enrollmentCount === 0) {
      await this.database.delete(schema.user).where(eq(schema.user.id, userId));
      return { deleted: true, anonymized: false };
    }

    await this.database
      .update(schema.user)
      .set({
        name: 'Deleted user',
        email: `deleted-${userId}@deleted.linkingdreams.local`,
        image: null,
        phoneNumber: null,
        bio: null,
        emailVerified: false,
        banned: true,
        banReason: 'Account deleted by user request',
      })
      .where(eq(schema.user.id, userId));
    await this.database
      .delete(schema.session)
      .where(eq(schema.session.userId, userId));

    return { deleted: false, anonymized: true };
  }
}
