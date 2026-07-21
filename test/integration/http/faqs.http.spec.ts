import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test';

import { schema } from '@db/schema';
import { FaqsController } from '@modules/platform/faqs/faqs.controller';
import { FaqsService } from '@modules/platform/faqs/faqs.service';
import { AuthorizationService } from '@shared/authorization.service';
import { createTestApp, type TestApp } from '../../helpers/app';
import { createTestDatabase } from '../../helpers/database';
import { adminSession, studentSession } from '../../helpers/session';

const handle = await createTestDatabase();
let api: TestApp;

beforeAll(async () => {
  api = await createTestApp(handle.db, {
    controllers: [FaqsController],
    providers: [FaqsService, AuthorizationService],
  });
});

afterAll(async () => {
  await api.close();
  await handle.close();
});

beforeEach(async () => {
  await handle.reset();
  await handle.db.insert(schema.faqs).values([
    {
      question: 'How do I enroll?',
      answer: 'Pick a course and check out.',
      category: 'Courses',
      order: 1,
      isPublished: true,
    },
    {
      question: 'Hidden draft',
      answer: 'Not public.',
      category: 'Drafts',
      order: 2,
      isPublished: false,
    },
  ]);
});

describe('GET /faqs', () => {
  test('serves published faqs to anonymous visitors', async () => {
    const { status, body } = await api.request('/faqs');

    expect(status).toBe(200);
    expect(body.hasMore).toBe(false);
    expect(body.data.map((f: any) => f.question)).toEqual(['How do I enroll?']);
  });

  test('serves published faqs to signed in students', async () => {
    const { body } = await api.request('/faqs', {
      session: studentSession('student-1'),
    });

    expect(body.data).toHaveLength(1);
  });

  test('includes drafts for platform admins', async () => {
    const { body } = await api.request('/faqs', { session: adminSession() });

    expect(body.data).toHaveLength(2);
    expect(body.data[1]).toHaveProperty('isPublished', false);
  });

  test('coerces and validates the query string', async () => {
    const ok = await api.request('/faqs?limit=1&page=1');
    expect(ok.status).toBe(200);
    expect(ok.body.limit).toBe(1);

    const bad = await api.request('/faqs?limit=500');
    expect(bad.status).toBe(400);
    expect(bad.body.message).toContain('limit must not be greater than 100');
  });

  test('rejects unknown query parameters', async () => {
    const { status, body } = await api.request('/faqs?unknown=1');

    expect(status).toBe(400);
    expect(body.message).toContain('property unknown should not exist');
  });
});

describe('GET /faqs/categories', () => {
  test('lists only published categories to visitors', async () => {
    const { status, body } = await api.request('/faqs/categories');

    expect(status).toBe(200);
    expect(body).toEqual(['Courses']);
  });

  test('lists every category to admins', async () => {
    const { body } = await api.request('/faqs/categories', {
      session: adminSession(),
    });

    expect(body).toEqual(['Courses', 'Drafts']);
  });
});

describe('GET /faqs/:id', () => {
  test('returns a published faq', async () => {
    const { status, body } = await api.request('/faqs/1');

    expect(status).toBe(200);
    expect(body.question).toBe('How do I enroll?');
  });

  test('hides drafts from visitors with a 404 body', async () => {
    const { status, body } = await api.request('/faqs/2');

    expect(status).toBe(404);
    expect(body.statusCode).toBe(404);
    expect(body.message).toContain('not found');
    expect(typeof body.timestamp).toBe('string');
  });

  test('shows drafts to admins', async () => {
    const { status, body } = await api.request('/faqs/2', {
      session: adminSession(),
    });

    expect(status).toBe(200);
    expect(body.isPublished).toBe(false);
  });

  test('rejects non numeric ids', async () => {
    const { status } = await api.request('/faqs/abc');

    expect(status).toBe(400);
  });
});
