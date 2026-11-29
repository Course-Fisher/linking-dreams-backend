import { afterAll, beforeEach, describe, expect, test } from 'bun:test';

import { schema } from '@db/schema';
import { AdvertisementsService } from '@modules/platform/advertisements/advertisements.service';
import { createTestDatabase } from '../helpers/database';

const handle = await createTestDatabase();
const service = new AdvertisementsService(handle.db, {} as never);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

const day = 24 * 60 * 60 * 1000;

async function ad(values: Partial<typeof schema.advertisements.$inferInsert>) {
  const [row] = await handle.db
    .insert(schema.advertisements)
    .values({
      title: 'Ad',
      type: 'popup',
      placement: 'center',
      isPublished: true,
      ...values,
    })
    .returning();
  return row;
}

describe('public advertisements', () => {
  test('only running ads are returned, any-screen ads included', async () => {
    const running = await ad({ screen: 'home', frequency: 'once_per_day' });
    const anyScreen = await ad({ screen: null });
    await ad({ screen: 'home', startsAt: new Date(Date.now() + day) });
    await ad({ screen: 'home', endsAt: new Date(Date.now() - day) });
    await ad({ screen: 'checkout' });

    const page = (await service.findAllForUser({
      screen: 'home',
    })) as unknown as {
      data: { id: number; frequency: string }[];
    };

    expect(page.data.map((a) => a.id).sort()).toEqual(
      [running.id, anyScreen.id].sort(),
    );
    expect(page.data.find((a) => a.id === running.id)?.frequency).toBe(
      'once_per_day',
    );
  });
});
