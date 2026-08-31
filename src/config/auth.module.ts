import { expo } from '@better-auth/expo';
import { i18n } from '@better-auth/i18n';
import { passkey } from '@better-auth/passkey';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { lastLoginMethod } from 'better-auth/plugins';
import { admin } from 'better-auth/plugins/admin';
import { bearer } from 'better-auth/plugins/bearer';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { organization } from 'better-auth/plugins/organization';
import { username } from 'better-auth/plugins/username';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createElement } from 'react';

import { DATABASE_CONNECTION } from '@db/database-connection';
import type { schema } from '@db/schema';
import { EmailService } from '@email/email.service';
import { ActionEmail } from '@email/templates/action-email';
import { OtpEmail } from '@email/templates/otp-email';
import { ac, memberRole, ownerRole } from './auth';
import {
  hashPassword,
  SCRYPT_PARAMS,
  VERIFY_CANDIDATES,
  verifyPassword,
} from './password';

function buildSocialProviders(config: ConfigService) {
  return {
    google: {
      clientId: config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      idTokenVerification: {
        audience: [
          config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
          '881310562687-qnro9uh0vsqqseqt3q11141jj0ij435d.apps.googleusercontent.com',
        ],
      },
    },
    facebook: {
      clientId: config.getOrThrow<string>('FACEBOOK_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('FACEBOOK_CLIENT_SECRET'),
    },
    apple: {
      clientId: config.getOrThrow<string>('APPLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('APPLE_CLIENT_SECRET'),
      idTokenVerification: {
        audience: [
          config.getOrThrow<string>('APPLE_CLIENT_ID'),
          config.get<string>(
            'APPLE_BUNDLE_ID',
            'com.placeholder.linkingdreams',
          ),
        ],
      },
    },
  };
}

@Module({
  imports: [
    AuthModule.forRootAsync({
      useFactory: (
        database: NodePgDatabase<typeof schema>,
        config: ConfigService,
        emailService: EmailService,
      ) => {
        const dashboardUrl = config.getOrThrow<string>('DASHBOARD_URL');
        const frontendUrl = config.getOrThrow<string>('FRONTEND_URL');
        const trustedOrigins = [dashboardUrl, frontendUrl];
        const isCrossSiteDeploy = config
          .getOrThrow<string>('BETTER_AUTH_URL')
          .startsWith('https://');
        const passkeyRpId = new URL(dashboardUrl).hostname;
        const frontendHostname = new URL(frontendUrl).hostname;

        return {
          disableTrustedOriginsCors: true,
          auth: betterAuth({
            database: drizzleAdapter(database, {
              provider: 'pg',
            }),
            emailAndPassword: {
              enabled: true,
              requireEmailVerification: true,
              password: {
                hash: (password: string) =>
                  hashPassword(password, SCRYPT_PARAMS),
                verify: ({
                  hash,
                  password,
                }: {
                  hash: string;
                  password: string;
                }) => verifyPassword(hash, password, VERIFY_CANDIDATES),
              },
              sendResetPassword: async ({ user, url }) => {
                const subject = 'Reset your Coursefisher password';
                await emailService.send(
                  user.email,
                  subject,
                  // eslint-disable-next-line @typescript-eslint/no-unsafe-call
                  createElement(ActionEmail, {
                    preview: subject,
                    intro:
                      'Click the button below to reset your password. This link expires in 1 hour.',
                    buttonLabel: 'Reset password',
                    url,
                  }),
                );
              },
            },
            emailVerification: {
              sendOnSignUp: false,
              autoSignInAfterVerification: true,
              sendVerificationEmail: async ({ user, url }) => {
                const subject = 'Verify your Coursefisher email address';
                await emailService.send(
                  user.email,
                  subject,
                  // eslint-disable-next-line @typescript-eslint/no-unsafe-call
                  createElement(ActionEmail, {
                    preview: subject,
                    intro:
                      'Click the button below to verify your email address.',
                    buttonLabel: 'Verify email',
                    url,
                  }),
                );
              },
            },
            user: {
              additionalFields: {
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
              },
            },
            socialProviders: buildSocialProviders(config),
            session: {
              additionalFields: {
                activeOrganizationKind: {
                  type: 'string',
                  required: false,
                  input: false,
                },
              },
            },
            plugins: [
              expo(),
              passkey({
                rpID: passkeyRpId,
                rpName: 'Coursefisher',
                origin: trustedOrigins,
              }),
              admin(),
              emailOTP({
                otpLength: 6,
                expiresIn: 60 * 10,
                sendVerificationOnSignUp: true,
                changeEmail: { enabled: true },
                sendVerificationOTP: async ({ email, otp, type }, ctx) => {
                  const requestOrigin = ctx?.request?.headers.get('origin');
                  const requestHostname = requestOrigin
                    ? URL.parse(requestOrigin)?.hostname
                    : undefined;
                  if (
                    type === 'email-verification' &&
                    requestHostname === frontendHostname
                  ) {
                    return;
                  }
                  const subject =
                    type === 'forget-password'
                      ? 'Reset your Coursefisher password'
                      : type === 'email-verification'
                        ? 'Verify your Coursefisher email address'
                        : type === 'change-email'
                          ? 'Confirm your new Coursefisher email'
                          : 'Your Coursefisher sign-in code';
                  const intro =
                    type === 'forget-password'
                      ? 'Use the code below to reset your password.'
                      : type === 'email-verification'
                        ? 'Use the code below to verify your email address.'
                        : type === 'change-email'
                          ? 'Use the code below to confirm changing your email address.'
                          : 'Use the code below to sign in.';
                  await emailService.send(
                    email,
                    subject,
                    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
                    createElement(OtpEmail, { preview: subject, intro, otp }),
                  );
                },
              }),
              bearer(),
              username({
                minUsernameLength: 3,
                maxUsernameLength: 30,
              }),
              lastLoginMethod(),
              i18n({
                translations: {
                  en: {
                    USER_NOT_FOUND: 'User not found',
                    INVALID_EMAIL_OR_PASSWORD: 'Invalid email or password',
                    INVALID_PASSWORD: 'Invalid password',
                    INVALID_USERNAME_OR_PASSWORD:
                      'Invalid username or password',
                    USERNAME_IS_ALREADY_TAKEN:
                      'That username is already taken. Please try another.',
                    USERNAME_TOO_SHORT: 'Username is too short',
                    USERNAME_TOO_LONG: 'Username is too long',
                    INVALID_USERNAME:
                      'A username can only contain letters, numbers and underscores',
                  },
                  ne: {
                    USER_NOT_FOUND: 'प्रयोगकर्ता फेला परेन',
                    INVALID_EMAIL_OR_PASSWORD: 'इमेल वा पासवर्ड अमान्य छ',
                    INVALID_PASSWORD: 'पासवर्ड अमान्य छ',
                    INVALID_USERNAME_OR_PASSWORD:
                      'प्रयोगकर्ता नाम वा पासवर्ड अमान्य छ',
                    USERNAME_IS_ALREADY_TAKEN:
                      'यो प्रयोगकर्ता नाम पहिले नै लिइएको छ। अर्को प्रयास गर्नुहोस्।',
                    USERNAME_TOO_SHORT: 'प्रयोगकर्ता नाम धेरै छोटो छ',
                    USERNAME_TOO_LONG: 'प्रयोगकर्ता नाम धेरै लामो छ',
                    INVALID_USERNAME:
                      'प्रयोगकर्ता नाममा अक्षर, अंक र अन्डरस्कोर मात्र हुन सक्छ',
                  },
                },
              }),
              organization({
                ac,
                roles: {
                  owner: ownerRole,
                  member: memberRole,
                },
                dynamicAccessControl: { enabled: true },
                teams: { enabled: false },
                schema: {
                  organization: {
                    additionalFields: {
                      kind: {
                        type: 'string',
                        defaultValue: 'platform',
                        input: false,
                      },
                    },
                  },
                },
                sendInvitationEmail: async (data) => {
                  const inviteUrl = `${dashboardUrl}/accept-invite?id=${data.invitation.id}`;
                  const subject = `You're invited to join ${data.organization.name} on Coursefisher`;
                  await emailService.send(
                    data.email,
                    subject,
                    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
                    createElement(ActionEmail, {
                      preview: subject,
                      intro: `${data.inviter.user.name} invited you to join ${data.organization.name}.`,
                      buttonLabel: 'Accept the invitation',
                      url: inviteUrl,
                    }),
                  );
                },
              }),
            ],
            disabledPaths: ['/is-username-available'],
            databaseHooks: {},
            trustedOrigins: [
              ...trustedOrigins,
              'linkingdreams://',
              'linkingdreams://*',
              'exp://',
              'exp://**',
              'exp://192.168.*.*:*/**',
            ],
            advanced: {
              cookiePrefix: 'ld-auth',
              ...(isCrossSiteDeploy
                ? {
                    defaultCookieAttributes: {
                      sameSite: 'none',
                      secure: true,
                    },
                  }
                : {}),
            },
          }),
        };
      },
      inject: [DATABASE_CONNECTION, ConfigService, EmailService],
    }),
  ],
  exports: [AuthModule],
})
export class AppAuthModule {}
