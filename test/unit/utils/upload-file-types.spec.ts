import { describe, expect, test } from 'bun:test';

import {
  isAcceptedDocument,
  isAcceptedImage,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
} from '@shared/upload-file-types';

describe('isAcceptedImage', () => {
  test('accepts known image mime types', () => {
    expect(isAcceptedImage({ mimetype: 'image/png' })).toBe(true);
    expect(isAcceptedImage({ mimetype: 'IMAGE/JPEG' })).toBe(true);
    expect(isAcceptedImage({ mimetype: 'image/heic' })).toBe(true);
  });

  test('falls back to the file extension', () => {
    expect(
      isAcceptedImage({
        mimetype: 'application/octet-stream',
        originalname: 'photo.WEBP',
      }),
    ).toBe(true);
  });

  test('rejects documents and unknown files', () => {
    expect(isAcceptedImage({ mimetype: 'application/pdf' })).toBe(false);
    expect(
      isAcceptedImage({ mimetype: 'text/plain', originalname: 'notes.txt' }),
    ).toBe(false);
    expect(isAcceptedImage({})).toBe(false);
  });

  test('ignores names without an extension', () => {
    expect(isAcceptedImage({ originalname: 'png' })).toBe(false);
  });
});

describe('isAcceptedDocument', () => {
  test('accepts office, pdf and csv mime types', () => {
    expect(isAcceptedDocument({ mimetype: 'application/pdf' })).toBe(true);
    expect(isAcceptedDocument({ mimetype: 'text/csv' })).toBe(true);
    expect(
      isAcceptedDocument({
        mimetype:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    ).toBe(true);
  });

  test('accepts any image mime type', () => {
    expect(isAcceptedDocument({ mimetype: 'image/svg+xml' })).toBe(true);
  });

  test('falls back to the file extension', () => {
    expect(
      isAcceptedDocument({
        mimetype: 'application/octet-stream',
        originalname: 'report.xlsx',
      }),
    ).toBe(true);
  });

  test('rejects executables and archives', () => {
    expect(
      isAcceptedDocument({
        mimetype: 'application/x-msdownload',
        originalname: 'setup.exe',
      }),
    ).toBe(false);
    expect(
      isAcceptedDocument({
        mimetype: 'application/zip',
        originalname: 'bundle.zip',
      }),
    ).toBe(false);
  });
});

describe('upload limits', () => {
  test('cap uploads at ten megabytes', () => {
    expect(MAX_IMAGE_SIZE_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_DOCUMENT_SIZE_BYTES).toBe(10 * 1024 * 1024);
  });
});
