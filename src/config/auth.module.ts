import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import type { schema } from '@db/schema';
import { AuthEmailService } from '@email/auth-emails';
import {
  buildAuthPlugins,
  sessionAdditionalFields,
  userAdditionalFields,
} from './auth-plugins';
import {
  APPLE_ORIGIN,
  buildSocialProviders,
  isAppleSignInEnabled,
} from './auth-social-providers';

@Module({
  imports: [
    AuthModule.forRootAsync({
      useFactory: (
        database: NodePgDatabase<typeof schema>,
        config: ConfigService,
        emails: AuthEmailService,
      ) => {
        const dashboardUrl = config.getOrThrow<string>('DASHBOARD_URL');
        const frontendUrl = config.getOrThrow<string>('FRONTEND_URL');
        const trustedOrigins = [dashboardUrl, frontendUrl];
        const isCrossSiteDeploy = config
          .getOrThrow<string>('BETTER_AUTH_URL')
          .startsWith('https://');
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
              sendResetPassword: ({ user, url }) =>
                emails.sendResetPasswordLink(user.email, url),
            },
            emailVerification: {
              sendOnSignUp: false,
              autoSignInAfterVerification: true,
              sendVerificationEmail: ({ user, url }) =>
                emails.sendVerificationLink(user.email, url),
            },
            user: { additionalFields: userAdditionalFields },
            session: { additionalFields: sessionAdditionalFields },
            socialProviders: buildSocialProviders(config),
            plugins: buildAuthPlugins({
              passkey: {
                rpID: new URL(dashboardUrl).hostname,
                rpName: 'Coursefisher',
                origin: trustedOrigins,
              },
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
                await emails.sendOtp(email, otp, type);
              },
              sendPhoneOTP: async ({ phoneNumber, code }) => {
                const smsUrl = config.get<string>('SMS_API_URL');
                if (!smsUrl) {
                  Logger.warn(
                    `SMS_API_URL unset; OTP for ${phoneNumber}: ${code}`,
                    'PhoneOTP',
                  );
                  return;
                }
                const response = await fetch(smsUrl, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${config.get<string>('SMS_API_TOKEN') ?? ''}`,
                  },
                  body: JSON.stringify({
                    to: phoneNumber,
                    from: config.get<string>('SMS_SENDER_ID'),
                    text: `Your Coursefisher verification code is ${code}`,
                  }),
                });
                if (!response.ok) {
                  Logger.error(
                    `SMS send failed: ${response.status}`,
                    'PhoneOTP',
                  );
                }
              },
              sendInvitationEmail: (data) =>
                emails.sendOrganizationInvite(data.email, {
                  inviterName: data.inviter.user.name,
                  organizationName: data.organization.name,
                  url: `${dashboardUrl}/accept-invite?id=${data.invitation.id}`,
                }),
            }),
            disabledPaths: [
              '/is-username-available',
              '/sign-in/phone-number',
              '/phone-number/send-otp',
              '/phone-number/verify',
              '/phone-number/request-password-reset',
              '/phone-number/reset-password',
            ],
            rateLimit: {
              enabled: true,
              window: 60,
              max: 100,
              customRules: {
                '/sign-in/email': { window: 60, max: 5 },
                '/sign-up/email': { window: 60, max: 5 },
                '/sign-in/email-otp': { window: 60, max: 5 },
                '/email-otp/send-verification-otp': { window: 60, max: 3 },
                '/email-otp/check-verification-otp': { window: 60, max: 5 },
                '/email-otp/reset-password': { window: 300, max: 5 },
                '/forget-password/email-otp': { window: 300, max: 3 },
                '/request-password-reset': { window: 300, max: 3 },
                '/reset-password': { window: 300, max: 5 },
                '/change-password': { window: 60, max: 5 },
                '/send-verification-email': { window: 300, max: 3 },
                '/phone-number/send-otp': { window: 300, max: 3 },
                '/phone-number/verify': { window: 60, max: 5 },
              },
            },
            databaseHooks: {},
            trustedOrigins: isAppleSignInEnabled(config)
              ? [...trustedOrigins, APPLE_ORIGIN]
              : trustedOrigins,
            advanced: {
              cookiePrefix: 'cf-auth',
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
      inject: [DATABASE_CONNECTION, ConfigService, AuthEmailService],
    }),
  ],
  exports: [AuthModule],
})
export class AppAuthModule {}
