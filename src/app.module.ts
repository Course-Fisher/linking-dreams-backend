import { Module } from '@nestjs/common';

import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';

import { AuthModule } from '@thallesp/nestjs-better-auth';
import { expo } from "@better-auth/expo";
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, organization } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { ac, ownerRole, memberRole, instructorOwnerRole } from './config/auth';
import { DATABASE_CONNECTION } from './common/database/database-connection';
import { DatabaseModule } from './common/database/database.module';
import { SharedModule } from './common/shared/shared.module';
import { CloudinaryModule } from './common/cloudinary/cloudinary.module';
import { schema } from './common/database/schema';

import { ContentModule } from './modules/content/content.module';
import { AdminModule } from './modules/admin/admin.module';
import { InstructorModule } from './modules/instructor/instructor.module';
import { OrganizationModule } from './modules/organization/organization.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    SharedModule,
    CloudinaryModule,

    AuthModule.forRootAsync({
      useFactory: (
        database: NodePgDatabase<typeof schema>,
        config: ConfigService,
      ) => ({
        auth: betterAuth({
          database: drizzleAdapter(database, {
            provider: 'pg',
          }),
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
            admin(),
            tanstackStartCookies(),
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
          trustedOrigins: [
            ...config
              .getOrThrow<string>("ADMIN_URLS")
              .split(",")
              .map((origin) => origin.trim())
              .filter(Boolean),

            "linkingdreams://",
            "linkingdreams://*",
            "exp://",
            "exp://**",
            "exp://192.168.*.*:*/**",
          ],
          advanced: {
            defaultCookieAttributes: {
              sameSite: 'none',
              secure: true,
              partitioned: true,
            },
          },
        }),
      }),
      inject: [DATABASE_CONNECTION, ConfigService],
    }),

    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000,
          limit: 10,
        },
      ],
    }),
    ContentModule,
    AdminModule,
    InstructorModule,
    OrganizationModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule { }
