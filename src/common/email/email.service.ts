import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ReactNode } from 'react';
import { Resend } from 'resend';

import { EMAIL_FROM } from '@config/email';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend: Resend | null;
  private readonly from = EMAIL_FROM;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('RESEND_API_KEY');

    if (!apiKey) {
      this.resend = null;
      return;
    }

    this.resend = new Resend(apiKey);
  }

  async send(
    to: string,
    subject: string,
    react: ReactNode,
    attachments?: { filename: string; content: Buffer }[],
  ): Promise<void> {
    if (!this.resend) {
      return;
    }

    try {
      const { error } = await this.resend.emails.send({
        from: this.from,
        to,
        subject,
        react,
        ...(attachments && { attachments }),
      });
      if (error) {
        this.logger.error(`Failed to send email to ${to}: ${error.message}`);
      }
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}`, error as Error);
    }
  }
}
