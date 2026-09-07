import { BadRequestException, Injectable } from '@nestjs/common';

import { StorageService } from '@storage/storage.service';
import { DocumentFileInput } from './documents.service';
import {
  MAX_DOCUMENT_SIZE_BYTES,
  isAcceptedDocument,
} from './upload-file-types';

@Injectable()
export class AttachmentUploadService {
  constructor(private readonly storage: StorageService) {}

  async uploadBatch(
    files: Express.Multer.File[] | undefined,
    folder: string,
  ): Promise<DocumentFileInput[]> {
    if (!files?.length) return [];

    for (const file of files) {
      if (!isAcceptedDocument(file)) {
        throw new BadRequestException(
          'Unsupported file type, upload an image, PDF, Word, Excel, or CSV file',
        );
      }
      if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
        throw new BadRequestException(
          `Each file must be smaller than ${MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)}MB`,
        );
      }
    }

    const uploaded: DocumentFileInput[] = [];
    for (const file of files) {
      const result = await this.storage.uploadPublic(file, folder);
      uploaded.push({ url: result.url, name: file.originalname });
    }
    return uploaded;
  }
}
