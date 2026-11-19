import { describe, expect, test } from 'bun:test';

import { toCsv } from '../../../src/modules/commerce/finance/finance-csv.util';

describe('toCsv', () => {
  test('quotes commas, quotes and line breaks', () => {
    const csv = toCsv(
      [{ a: 'x,y', b: 'say "hi"', c: 'one\ntwo' }],
      ['a', 'b', 'c'],
    );
    expect(csv).toBe('a,b,c\n"x,y","say ""hi""","one\ntwo"');
  });

  test('neutralises spreadsheet formulas in text but not numbers', () => {
    const csv = toCsv(
      [{ a: '=SUM(A1)', b: '+cmd|x', c: -5, d: '@x' }],
      ['a', 'b', 'c', 'd'],
    );
    expect(csv).toBe("a,b,c,d\n'=SUM(A1),'+cmd|x,-5,'@x");
  });

  test('renders empty values as blank cells', () => {
    expect(toCsv([{ a: null, b: undefined }], ['a', 'b'])).toBe('a,b\n,');
  });
});

describe('toCsv phone numbers', () => {
  test('keeps phone numbers intact', () => {
    expect(toCsv([{ a: '+977 98-0000-0000' }], ['a'])).toBe(
      'a\n+977 98-0000-0000',
    );
  });
});
