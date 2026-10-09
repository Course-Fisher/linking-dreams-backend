import { expo } from '@better-auth/expo';
import { i18n } from '@better-auth/i18n';
import { passkey } from '@better-auth/passkey';
import { lastLoginMethod } from 'better-auth/plugins';
import { admin } from 'better-auth/plugins/admin';
import { bearer } from 'better-auth/plugins/bearer';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { organization } from 'better-auth/plugins/organization';
import { phoneNumber } from 'better-auth/plugins/phone-number';
import { username } from 'better-auth/plugins/username';

import { ac, memberRole, ownerRole } from './auth';
import { authTranslations } from './auth-translations';

export const userAdditionalFields = {
  accountType: {
    type: 'string',
    required: false,
    input: true,
  },
  phoneNumber: {
    type: 'string',
    required: false,
    input: true,
  },
  whatsappNumber: {
    type: 'string',
    required: false,
    input: true,
  },
} as const;

export const sessionAdditionalFields = {
  activeOrganizationKind: {
    type: 'string',
    required: false,
    input: false,
  },
} as const;

type EmailOtpOptions = Parameters<typeof emailOTP>[0];
type OrganizationOptions = NonNullable<Parameters<typeof organization>[0]>;
type PasskeyOptions = Parameters<typeof passkey>[0];
type PhoneNumberOptions = NonNullable<Parameters<typeof phoneNumber>[0]>;

interface AuthPluginOptions {
  passkey?: PasskeyOptions;
  sendVerificationOTP?: EmailOtpOptions['sendVerificationOTP'];
  sendInvitationEmail?: OrganizationOptions['sendInvitationEmail'];
  sendPhoneOTP?: PhoneNumberOptions['sendOTP'];
}

export function buildAuthPlugins(options: AuthPluginOptions = {}) {
  return [
    expo(),
    passkey(options.passkey),
    admin(),
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      sendVerificationOnSignUp: false,
      changeEmail: { enabled: true },
      sendVerificationOTP:
        options.sendVerificationOTP ?? (() => Promise.resolve()),
    }),
    bearer(),
    username({
      minUsernameLength: 3,
      maxUsernameLength: 30,
    }),
    phoneNumber({
      otpLength: 6,
      expiresIn: 60 * 5,
      allowedAttempts: 5,
      sendOTP: options.sendPhoneOTP ?? (() => Promise.resolve()),
    }),
    lastLoginMethod(),
    i18n({ translations: authTranslations }),
    organization({
      ac,
      roles: {
        owner: ownerRole,
        member: memberRole,
      },
      dynamicAccessControl: { enabled: true },
      teams: { enabled: false },
      sendInvitationEmail: options.sendInvitationEmail,
    }),
  ];
}
