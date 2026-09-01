import 'dotenv/config';

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { schema } from '@db/schema';
import {
  buildAuthPlugins,
  sessionAdditionalFields,
  userAdditionalFields,
} from './auth-plugins';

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
  user: { additionalFields: userAdditionalFields },
  session: { additionalFields: sessionAdditionalFields },
  plugins: buildAuthPlugins(),
  databaseHooks: {},
  trustedOrigins: [process.env.DASHBOARD_URL, process.env.FRONTEND_URL].filter(
    (url): url is string => Boolean(url),
  ),
});
