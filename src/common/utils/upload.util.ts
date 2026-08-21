import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const DOCUMENT_MIME_TYPES = new Set([...IMAGE_MIME_TYPES, 'application/pdf']);

function multerOptions(
  allowedMimeTypes: Set<string>,
  maxFileSizeBytes: number,
): MulterOptions {
  return {
    limits: { fileSize: maxFileSizeBytes },
    fileFilter: (_req, file, callback) => {
      if (!allowedMimeTypes.has(file.mimetype)) {
        callback(
          new BadRequestException(`Unsupported file type: ${file.mimetype}`),
          false,
        );
        return;
      }
      callback(null, true);
    },
  };
}

export const IMAGE_UPLOAD_OPTIONS: MulterOptions = multerOptions(
  IMAGE_MIME_TYPES,
  5 * 1024 * 1024,
);

export const DOCUMENT_UPLOAD_OPTIONS: MulterOptions = multerOptions(
  DOCUMENT_MIME_TYPES,
  10 * 1024 * 1024,
);
