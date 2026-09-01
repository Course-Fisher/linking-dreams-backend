import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

import { connectionString } from './scripts/utils/db';

export default defineConfig({
  out: './drizzle',
  schema: './src/common/database/schema/index.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: connectionString(),
  },
});
