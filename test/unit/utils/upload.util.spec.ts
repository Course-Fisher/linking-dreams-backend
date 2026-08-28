import { describe, expect, mock, test } from 'bun:test';
import { BadRequestException } from '@nestjs/common';

import {
  DOCUMENT_UPLOAD_OPTIONS,
  IMAGE_UPLOAD_OPTIONS,
} from '@utils/upload.util';

type FilterCallback = (error: Error | null, accept: boolean) => void;

function filter(
  options: typeof IMAGE_UPLOAD_OPTIONS,
  file: { mimetype?: string; originalname?: string },
) {
  const callback = mock<FilterCallback>(() => undefined);
  options.fileFilter!({} as never, file as never, callback);
  return callback.mock.calls[0];
}

describe('IMAGE_UPLOAD_OPTIONS', () => {
  test('limits the file size to ten megabytes', () => {
    expect(IMAGE_UPLOAD_OPTIONS.limits?.fileSize).toBe(10 * 1024 * 1024);
  });

  test('accepts image uploads', () => {
    expect(filter(IMAGE_UPLOAD_OPTIONS, { mimetype: 'image/png' })).toEqual([
      null,
      true,
    ]);
  });

  test('rejects other uploads with a bad request', () => {
    const [error, accepted] = filter(IMAGE_UPLOAD_OPTIONS, {
      mimetype: 'application/pdf',
      originalname: 'a.pdf',
    })!;
    expect(accepted).toBe(false);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error?.message).toContain('Unsupported image');
  });
});

describe('DOCUMENT_UPLOAD_OPTIONS', () => {
  test('accepts pdf uploads', () => {
    expect(
      filter(DOCUMENT_UPLOAD_OPTIONS, { mimetype: 'application/pdf' }),
    ).toEqual([null, true]);
  });

  test('rejects unsupported types with a bad request', () => {
    const [error, accepted] = filter(DOCUMENT_UPLOAD_OPTIONS, {
      mimetype: 'application/zip',
      originalname: 'a.zip',
    })!;
    expect(accepted).toBe(false);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error?.message).toContain('Unsupported file type');
  });
});
