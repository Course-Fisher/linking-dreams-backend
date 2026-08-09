import { expo } from '@better-auth/expo';
import { i18n } from '@better-auth/i18n';
import { passkey } from '@better-auth/passkey';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins/admin';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins/bearer';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { lastLoginMethod } from 'better-auth/plugins';
import { organization } from 'better-auth/plugins/organization';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import type { schema } from '@db/schema';
import { EmailService } from '@email/email.service';
import { ac, instructorOwnerRole, memberRole, ownerRole } from './auth';

function buildSocialProviders(config: ConfigService) {
  return {
    google: {
      clientId: config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
    },
    facebook: {
      clientId: config.getOrThrow<string>('FACEBOOK_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('FACEBOOK_CLIENT_SECRET'),
    },
    apple: {
      clientId: config.getOrThrow<string>('APPLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('APPLE_CLIENT_SECRET'),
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

        return {
          disableTrustedOriginsCors: true,
          auth: betterAuth({
            database: drizzleAdapter(database, {
              provider: 'pg',
            }),
            emailAndPassword: {
              enabled: true,
              requireEmailVerification: true,
              sendResetPassword: async ({ user, url }) => {
                await emailService.send(
                  user.email,
                  'Reset your Linking Dreams password',
                  `<p>Click the link below to reset your password. This link expires in 1 hour.</p>
                 <p><a href="${url}">${url}</a></p>`,
                );
              },
            },
            emailVerification: {
              sendOnSignUp: false,
              autoSignInAfterVerification: true,
              sendVerificationEmail: async ({ user, url }) => {
                await emailService.send(
                  user.email,
                  'Verify your Linking Dreams email address',
                  `<p>Click the link below to verify your email address.</p>
                 <p><a href="${url}">${url}</a></p>`,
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
                bio: {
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
                rpName: 'Linking Dreams',
                origin: trustedOrigins,
              }),
              admin(),
              emailOTP({
                otpLength: 6,
                expiresIn: 60 * 10,
                sendVerificationOnSignUp: true,
                sendVerificationOTP: async ({ email, otp, type }, ctx) => {
                  if (
                    type === 'email-verification' &&
                    ctx?.request?.headers.get('origin') === frontendUrl
                  ) {
                    return;
                  }
                  const subject =
                    type === 'forget-password'
                      ? 'Reset your Linking Dreams password'
                      : type === 'email-verification'
                        ? 'Verify your Linking Dreams email address'
                        : 'Your Linking Dreams sign-in code';
                  const intro =
                    type === 'forget-password'
                      ? 'Use the code below to reset your password.'
                      : type === 'email-verification'
                        ? 'Use the code below to verify your email address.'
                        : 'Use the code below to sign in.';
                  await emailService.send(
                    email,
                    subject,
                    `<p>${intro}</p>
                     <p style="font-size:24px;font-weight:bold;letter-spacing:4px;">${otp}</p>
                     <p>This code expires in 10 minutes. If you didn't request it, you can safely ignore this email.</p>`,
                  );
                },
              }),
              bearer(),
              lastLoginMethod(),
              i18n({
                translations: {
                  en: {
                    USER_NOT_FOUND: 'User not found',
                    INVALID_EMAIL_OR_PASSWORD: 'Invalid email or password',
                    INVALID_PASSWORD: 'Invalid password',
                  },
                  ne: {
                    USER_NOT_FOUND: 'प्रयोगकर्ता फेला परेन',
                    INVALID_EMAIL_OR_PASSWORD: 'इमेल वा पासवर्ड अमान्य छ',
                    INVALID_PASSWORD: 'पासवर्ड अमान्य छ',
                  },
                },
              }),
              organization({
                ac,
                roles: {
                  owner: ownerRole,
                  member: memberRole,
                  'instructor-owner': instructorOwnerRole,
                },
                dynamicAccessControl: { enabled: true },
                teams: { enabled: false },
                schema: {
                  organization: {
                    additionalFields: {
                      kind: {
                        type: 'string',
                        defaultValue: 'instructor',
                        input: false,
                      },
                    },
                  },
                },
                sendInvitationEmail: async (data) => {
                  const inviteUrl = `${dashboardUrl}/accept-invite?id=${data.invitation.id}`;
                  await emailService.send(
                    data.email,
                    `You're invited to join ${data.organization.name} on Linking Dreams`,
                    `<p>${data.inviter.user.name} invited you to join ${data.organization.name}.</p>
                   <p><a href="${inviteUrl}">Accept the invitation</a></p>`,
                  );
                },
              }),
            ],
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
