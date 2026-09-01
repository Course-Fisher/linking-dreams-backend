import { Injectable } from '@nestjs/common';
import { EMAIL_BRAND_NAME } from '@config/email';
import { EmailService } from './email.service';
import { ActionEmail } from './templates/action-email';
import { OtpEmail } from './templates/otp-email';

type OtpType =
  'forget-password' | 'email-verification' | 'change-email' | 'sign-in';

const OTP_COPY: Record<OtpType, { subject: string; intro: string }> = {
  'forget-password': {
    subject: `Reset your ${EMAIL_BRAND_NAME} password`,
    intro: 'Use the code below to reset your password.',
  },
  'email-verification': {
    subject: `Verify your ${EMAIL_BRAND_NAME} email address`,
    intro: 'Use the code below to verify your email address.',
  },
  'change-email': {
    subject: `Confirm your new ${EMAIL_BRAND_NAME} email`,
    intro: 'Use the code below to confirm changing your email address.',
  },
  'sign-in': {
    subject: `Your ${EMAIL_BRAND_NAME} sign-in code`,
    intro: 'Use the code below to sign in.',
  },
};

@Injectable()
export class AuthEmailService {
  constructor(private readonly email: EmailService) {}

  private action(
    to: string,
    subject: string,
    intro: string,
    buttonLabel: string,
    url: string,
  ) {
    return this.email.send(
      to,
      subject,
      <ActionEmail
        preview={subject}
        intro={intro}
        buttonLabel={buttonLabel}
        url={url}
      />,
    );
  }

  sendResetPasswordLink(to: string, url: string) {
    const subject = `Reset your ${EMAIL_BRAND_NAME} password`;
    return this.action(
      to,
      subject,
      'Click the button below to reset your password. This link expires in 1 hour.',
      'Reset password',
      url,
    );
  }

  sendVerificationLink(to: string, url: string) {
    const subject = `Verify your ${EMAIL_BRAND_NAME} email address`;
    return this.action(
      to,
      subject,
      'Click the button below to verify your email address.',
      'Verify email',
      url,
    );
  }

  sendOtp(to: string, otp: string, type: string) {
    const { subject, intro } = OTP_COPY[type as OtpType] ?? OTP_COPY['sign-in'];
    return this.email.send(
      to,
      subject,
      <OtpEmail preview={subject} intro={intro} otp={otp} />,
    );
  }

  sendOrganizationInvite(
    to: string,
    opts: { inviterName: string; organizationName: string; url: string },
  ) {
    const subject = `You're invited to join ${opts.organizationName} on ${EMAIL_BRAND_NAME}`;
    return this.action(
      to,
      subject,
      `${opts.inviterName} invited you to join ${opts.organizationName}.`,
      'Accept the invitation',
      opts.url,
    );
  }
}
