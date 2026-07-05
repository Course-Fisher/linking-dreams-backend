import { describe, expect, test } from 'bun:test';

import { paginate } from '@utils/pagination.util';

describe('paginate', () => {
  test('reports no further pages when the result fits the limit', () => {
    expect(paginate([1, 2, 3], 5, 1)).toEqual({
      data: [1, 2, 3],
      page: 1,
      limit: 5,
      hasMore: false,
    });
  });

  test('treats an exactly full page as the last page', () => {
    const result = paginate([1, 2, 3], 3, 2);
    expect(result.hasMore).toBe(false);
    expect(result.data).toEqual([1, 2, 3]);
  });

  test('trims the look-ahead row and flags more pages', () => {
    const result = paginate([1, 2, 3, 4], 3, 1);
    expect(result.hasMore).toBe(true);
    expect(result.data).toEqual([1, 2, 3]);
  });

  test('handles an empty result set', () => {
    expect(paginate([], 10, 4)).toEqual({
      data: [],
      page: 4,
      limit: 10,
      hasMore: false,
    });
  });

  test('does not mutate the input array', () => {
    const rows = [1, 2, 3, 4];
    paginate(rows, 2, 1);
    expect(rows).toEqual([1, 2, 3, 4]);
  });
});
