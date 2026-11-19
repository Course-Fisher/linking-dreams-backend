import { Injectable } from '@nestjs/common';
import { EMAIL_BRAND_NAME } from '@config/email';
import { EmailService } from './email.service';
import { ActionEmail } from './templates/action-email';

@Injectable()
export class InstructorEmailService {
  constructor(private readonly email: EmailService) {}

  sendApproved(to: string, name: string, dashboardUrl: string) {
    const subject = `Welcome to ${EMAIL_BRAND_NAME}, your instructor profile is approved`;
    return this.email.send(
      to,
      subject,
      <ActionEmail
        preview={subject}
        intro={`Hi ${name}, congratulations! Your instructor profile has been approved. You can now open your instructor dashboard and start creating courses.`}
        buttonLabel="Open instructor dashboard"
        url={`${dashboardUrl}/instructor`}
        note={`We're excited to have you on board. The ${EMAIL_BRAND_NAME} team`}
      />,
    );
  }

  sendChangesRequested(
    to: string,
    name: string,
    reason: string,
    dashboardUrl: string,
  ) {
    const subject = `Update needed, your ${EMAIL_BRAND_NAME} instructor profile requires changes`;
    return this.email.send(
      to,
      subject,
      <ActionEmail
        preview={subject}
        intro={`Hi ${name}, thank you for applying to become an instructor on ${EMAIL_BRAND_NAME}. We could not approve your application yet. Reason: ${reason}`}
        buttonLabel="Update and resubmit"
        url={`${dashboardUrl}/onboarding`}
        note="If you have any questions, please reach out to our support team."
      />,
    );
  }
}
