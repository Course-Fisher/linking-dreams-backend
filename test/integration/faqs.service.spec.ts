import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { NotFoundException } from '@nestjs/common';

import { FaqsService } from '@modules/platform/faqs/faqs.service';
import { createTestDatabase } from '../helpers/database';

const handle = await createTestDatabase();
const service = new FaqsService(handle.db);

afterAll(() => handle.close());
beforeEach(() => handle.reset());

async function seedFaqs() {
  const payments = await service.create({
    question: 'How do I pay?',
    answer: 'Use eSewa or a bank transfer.',
    category: 'Payments',
    order: 2,
    isPublished: true,
  });
  const refunds = await service.create({
    question: 'Can I get a refund?',
    answer: 'Within seven days of enrolling.',
    category: 'Payments',
    order: 1,
    isPublished: true,
  });
  const account = await service.create({
    question: 'How do I reset my password?',
    answer: 'Use the forgot password link.',
    category: 'Account',
    order: 3,
    isPublished: true,
  });
  const draft = await service.create({
    question: 'Unreleased question',
    answer: 'Not ready yet.',
    category: 'Drafts',
  });
  return { payments, refunds, account, draft };
}

describe('FaqsService public reads', () => {
  test('hides drafts and orders by the configured order', async () => {
    await seedFaqs();

    const page = await service.findAllForUser({});
    expect(page.data.map((f) => f.question)).toEqual([
      'Can I get a refund?',
      'How do I pay?',
      'How do I reset my password?',
    ]);
    expect(page.hasMore).toBe(false);
  });

  test('exposes only the public columns', async () => {
    await seedFaqs();

    const [first] = (await service.findAllForUser({})).data;
    expect(Object.keys(first).sort()).toEqual([
      'answer',
      'category',
      'id',
      'question',
    ]);
  });

  test('filters by category and search term', async () => {
    await seedFaqs();

    const payments = await service.findAllForUser({ category: 'Payments' });
    expect(payments.data).toHaveLength(2);

    const searched = await service.findAllForUser({ search: 'PASSWORD' });
    expect(searched.data.map((f) => f.question)).toEqual([
      'How do I reset my password?',
    ]);
  });

  test('paginates with a look-ahead row', async () => {
    await seedFaqs();

    const first = await service.findAllForUser({ limit: 2, page: 1 });
    expect(first.data).toHaveLength(2);
    expect(first.hasMore).toBe(true);

    const second = await service.findAllForUser({ limit: 2, page: 2 });
    expect(second.data).toHaveLength(1);
    expect(second.hasMore).toBe(false);
  });

  test('lists categories of published faqs only', async () => {
    await seedFaqs();

    expect(await service.findCategories(false)).toEqual([
      'Account',
      'Payments',
    ]);
    expect(await service.findCategories(true)).toEqual([
      'Account',
      'Drafts',
      'Payments',
    ]);
  });

  test('does not serve unpublished faqs by id', async () => {
    const { draft, payments } = await seedFaqs();

    await expect(service.findOne(draft.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await service.findOne(payments.id)).question).toBe('How do I pay?');
  });
});

describe('FaqsService admin operations', () => {
  test('includes drafts and filters by publication state', async () => {
    await seedFaqs();

    expect((await service.findAllForAdmin({})).data).toHaveLength(4);
    const drafts = await service.findAllForAdmin({ isPublished: false });
    expect(drafts.data.map((f) => f.category)).toEqual(['Drafts']);
  });

  test('serves unpublished faqs by id', async () => {
    const { draft } = await seedFaqs();
    expect((await service.findOneForAdmin(draft.id)).isPublished).toBe(false);
  });

  test('updates a faq', async () => {
    const { draft } = await seedFaqs();

    const updated = await service.update(draft.id, { isPublished: true });
    expect(updated.isPublished).toBe(true);
    expect((await service.findOne(draft.id)).question).toBe(
      'Unreleased question',
    );
  });

  test('reorders several faqs in one call', async () => {
    const { payments, refunds, account } = await seedFaqs();

    await service.reorder([
      { id: account.id, order: 0 },
      { id: payments.id, order: 5 },
      { id: refunds.id, order: 9 },
    ]);

    const page = await service.findAllForUser({});
    expect(page.data.map((f) => f.id)).toEqual([
      account.id,
      payments.id,
      refunds.id,
    ]);
  });

  test('treats an empty reorder as a no-op', async () => {
    expect(await service.reorder([])).toEqual({ success: true });
  });

  test('removes a faq and reports missing ones', async () => {
    const { draft } = await seedFaqs();

    expect(await service.remove(draft.id)).toEqual({ success: true });
    await expect(service.remove(draft.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.update(draft.id, { answer: 'Changed' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
