import { afterAll, beforeEach, describe, expect, test } from 'bun:test';

import { schema } from '@db/schema';
import { createTestDatabase } from '../helpers/database';
import { createFactories } from '../helpers/factories';

const handle = await createTestDatabase();
const factories = createFactories(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

describe('test database', () => {
  test('creates rows through the factories', async () => {
    const teacher = await factories.user();
    const course = await factories.course(teacher.id);
    const rows = await handle.db.select().from(schema.courses);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(course.id);
  });

  test('reset clears rows and restarts identities', async () => {
    const teacher = await factories.user();
    await factories.course(teacher.id);
    await handle.reset();
    expect(await handle.db.select().from(schema.courses)).toHaveLength(0);
    const again = await factories.user();
    const course = await factories.course(again.id);
    expect(course.id).toBe(1);
  });
});
