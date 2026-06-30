import 'dotenv/config';

import { expo } from '@better-auth/expo';
import { i18n } from '@better-auth/i18n';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins/admin';
import { bearer } from 'better-auth/plugins/bearer';
import { lastLoginMethod } from 'better-auth/plugins';
import { organization } from 'better-auth/plugins/organization';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '../common/database/schema';
import { ac, instructorOwnerRole, memberRole, ownerRole } from './auth';

export const auth = betterAuth({
  database: drizzleAdapter(
    drizzle(new Pool({ connectionString: process.env.DATABASE_URL }), {
      schema,
    }),
    { provider: 'pg' },
  ),
  emailAndPassword: {
    enabled: true,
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
    passkey(),
    admin(),
    bearer(),
    tanstackStartCookies(),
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
    }),
  ],
  databaseHooks: {},
  trustedOrigins: (process.env.ADMIN_URLS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
});
