import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

import {
  isAcceptedDocument,
  isAcceptedImage,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
} from '@shared/upload-file-types';

type AcceptCheck = (file: {
  mimetype?: string;
  originalname?: string;
}) => boolean;

function multerOptions(
  isAccepted: AcceptCheck,
  maxFileSizeBytes: number,
  rejectionMessage: string,
): MulterOptions {
  return {
    limits: { fileSize: maxFileSizeBytes },
    fileFilter: (_req, file, callback) => {
      if (!isAccepted(file)) {
        callback(new BadRequestException(rejectionMessage), false);
        return;
      }
      callback(null, true);
    },
  };
}

export const IMAGE_UPLOAD_OPTIONS: MulterOptions = multerOptions(
  isAcceptedImage,
  MAX_IMAGE_SIZE_BYTES,
  `Unsupported image, upload a JPEG, PNG, WebP, GIF, HEIC, TIFF or BMP file under ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)}MB`,
);

export const DOCUMENT_UPLOAD_OPTIONS: MulterOptions = multerOptions(
  isAcceptedDocument,
  MAX_DOCUMENT_SIZE_BYTES,
  `Unsupported file type, upload an image, PDF, Word, Excel, or CSV file under ${MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)}MB`,
);
