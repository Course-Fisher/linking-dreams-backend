import { describe, expect, test } from 'bun:test';

import { sanitizeRichText } from '../../../src/common/utils/rich-text.util';

describe('sanitizeRichText', () => {
  test('keeps the formatting the editor produces', () => {
    const html =
      '<h2>Plan</h2><p style="text-align: center"><strong>Bold</strong> and <em>italic</em></p><ul><li>One</li></ul>';

    expect(sanitizeRichText(html)).toBe(
      '<h2>Plan</h2><p style="text-align:center"><strong>Bold</strong> and <em>italic</em></p><ul><li>One</li></ul>',
    );
  });

  test('removes scripts, event handlers and iframes', () => {
    const dirty =
      '<p onclick="steal()">Hi</p><script>alert(1)</script><iframe src="https://evil.test"></iframe>';

    expect(sanitizeRichText(dirty)).toBe('<p>Hi</p>');
  });

  test('drops javascript links and forces safe link attributes', () => {
    expect(
      sanitizeRichText('<a href="javascript:alert(1)">x</a>'),
    ).not.toContain('javascript');
    expect(sanitizeRichText('<a href="https://example.com">site</a>')).toBe(
      '<a href="https://example.com" rel="noopener noreferrer" target="_blank">site</a>',
    );
  });

  test('removes images and unknown styles', () => {
    expect(
      sanitizeRichText(
        '<img src=x onerror=alert(1)><p style="position:fixed">a</p>',
      ),
    ).toBe('<p>a</p>');
  });

  test('passes null and undefined through', () => {
    expect(sanitizeRichText(null)).toBeNull();
    expect(sanitizeRichText(undefined)).toBeUndefined();
  });

  test('leaves plain text from older descriptions untouched', () => {
    expect(sanitizeRichText('Just a plain sentence.')).toBe(
      'Just a plain sentence.',
    );
  });
});
