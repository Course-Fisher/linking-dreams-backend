import 'reflect-metadata';
import {
  Module,
  type INestApplication,
  type ModuleMetadata,
  ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { UserSession } from '@thallesp/nestjs-better-auth';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { AllExceptionsFilter } from '@filters/http-exception.filter';
import type { TestDatabase } from './database';

export const SESSION_HEADER = 'x-test-session';

export interface TestApp {
  app: INestApplication;
  url: string;
  request: (
    path: string,
    init?: {
      method?: string;
      body?: unknown;
      session?: UserSession;
    },
  ) => Promise<{ status: number; body: any }>;
  close: () => Promise<void>;
}

export async function createTestApp(
  db: TestDatabase,
  metadata: Pick<ModuleMetadata, 'controllers' | 'providers'>,
): Promise<TestApp> {
  @Module({
    controllers: metadata.controllers,
    providers: [
      { provide: DATABASE_CONNECTION, useValue: db },
      ...(metadata.providers ?? []),
    ],
  })
  class TestModule {}

  const app = await NestFactory.create<NestExpressApplication>(TestModule, {
    logger: false,
    abortOnError: false,
  });
  app.use(
    (
      req: { headers: Record<string, unknown>; session?: unknown },
      _res: unknown,
      next: () => void,
    ) => {
      const raw = req.headers[SESSION_HEADER];
      if (typeof raw === 'string') req.session = JSON.parse(raw);
      next();
    },
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.listen(0);

  const url = await app.getUrl();
  const base = url.replace('[::1]', 'localhost');

  return {
    app,
    url: base,
    request: async (path, init = {}) => {
      const headers: Record<string, string> = {};
      if (init.body !== undefined) headers['content-type'] = 'application/json';
      if (init.session) headers[SESSION_HEADER] = JSON.stringify(init.session);

      const response = await fetch(`${base}${path}`, {
        method: init.method ?? 'GET',
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
      const text = await response.text();
      return {
        status: response.status,
        body: text ? JSON.parse(text) : undefined,
      };
    },
    close: () => app.close(),
  };
}
