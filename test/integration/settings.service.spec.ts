import { afterAll, beforeEach, describe, expect, test } from 'bun:test';

import { schema } from '@db/schema';
import { SettingsService } from '@modules/platform/settings/settings.service';
import { createTestDatabase } from '../helpers/database';

const handle = await createTestDatabase();
const service = new SettingsService(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

describe('SettingsService', () => {
  test('creates the singleton row on first read', async () => {
    expect(await handle.db.select().from(schema.appSettings)).toHaveLength(0);

    const settings = await service.get();
    expect(settings.id).toBeGreaterThan(0);
    expect(await handle.db.select().from(schema.appSettings)).toHaveLength(1);
  });

  test('keeps a single row across reads', async () => {
    const first = await service.get();
    const second = await service.get();

    expect(second.id).toBe(first.id);
    expect(await handle.db.select().from(schema.appSettings)).toHaveLength(1);
  });

  test('persists updates', async () => {
    await service.update({ siteName: 'Coursefisher' });

    expect((await service.get()).siteName).toBe('Coursefisher');
  });

  test('public settings only include the whitelisted keys', async () => {
    await service.update({ siteName: 'Coursefisher' });

    const publicSettings = await service.getPublic();
    expect(publicSettings.siteName).toBe('Coursefisher');
    expect(publicSettings).not.toHaveProperty('id');
    expect(publicSettings).not.toHaveProperty('termsContent');
  });

  test('contact info only includes the contact keys', async () => {
    await service.update({ supportEmail: 'help@example.com' });

    const contact = await service.getContact();
    expect(contact.supportEmail).toBe('help@example.com');
    expect(contact).not.toHaveProperty('siteName');
  });

  test('stamps the terms timestamp only when the content changes', async () => {
    await service.update({ termsContent: 'Version one' });
    const first = (await service.getTerms()).updatedAt;
    expect(first).toBeInstanceOf(Date);

    await new Promise((resolve) => setTimeout(resolve, 10));
    await service.update({ termsContent: 'Version one' });
    expect((await service.getTerms()).updatedAt).toEqual(first);

    await new Promise((resolve) => setTimeout(resolve, 10));
    await service.update({ termsContent: 'Version two' });
    const third = (await service.getTerms()).updatedAt!;
    expect(third.getTime()).toBeGreaterThan(first!.getTime());
  });

  test('tracks the privacy policy independently of the terms', async () => {
    await service.update({ privacyContent: 'We keep little data.' });

    const privacy = await service.getPrivacy();
    expect(privacy.content).toBe('We keep little data.');
    expect(privacy.updatedAt).toBeInstanceOf(Date);
    expect((await service.getTerms()).updatedAt).toBeNull();
  });
});
