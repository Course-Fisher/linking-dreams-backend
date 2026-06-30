import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend: Resend | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('RESEND_API_KEY');
    this.from =
      config.get<string>('EMAIL_FROM') ??
      'Linking Dreams <onboarding@resend.dev>';

    if (!apiKey) {
      this.logger.warn('RESEND_API_KEY not set, emails are disabled');
      this.resend = null;
      return;
    }

    this.resend = new Resend(apiKey);
  }

  async send(to: string, subject: string, html: string): Promise<void> {
    if (!this.resend) {
      this.logger.debug(
        `Email suppressed (no API key), to: ${to}, subject: ${subject}`,
      );
      return;
    }

    try {
      await this.resend.emails.send({ from: this.from, to, subject, html });
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}`, error as Error);
    }
  }
}
