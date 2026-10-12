import { describe, expect, test } from 'bun:test';

import { discountPercent } from '@utils/discount.util';

describe('discountPercent', () => {
  test('computes the percentage with two decimals', () => {
    expect(discountPercent(1000, 250)).toBe('25.00');
    expect(discountPercent('3000', '1000')).toBe('33.33');
  });

  test('caps the percentage at one hundred', () => {
    expect(discountPercent(500, 900)).toBe('100.00');
  });

  test('returns zero when there is no discount', () => {
    expect(discountPercent(1000, 0)).toBe('0.00');
    expect(discountPercent(1000, null)).toBe('0.00');
    expect(discountPercent(1000, undefined)).toBe('0.00');
  });

  test('returns zero when the original amount is not positive', () => {
    expect(discountPercent(0, 100)).toBe('0.00');
    expect(discountPercent(null, 100)).toBe('0.00');
    expect(discountPercent(-10, 5)).toBe('0.00');
  });
});
