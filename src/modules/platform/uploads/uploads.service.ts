import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '@shared/authorization.service';
import {
  DOCUMENT_MIME_TYPES,
  IMAGE_MIME_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
} from '@shared/upload-file-types';
import { StorageService } from '@storage/storage.service';
import { PresignUploadDto } from './dto/presign-upload.dto';

@Injectable()
export class UploadsService {
  constructor(
    private readonly storage: StorageService,
    private readonly authorization: AuthorizationService,
  ) {}

  presign(dto: PresignUploadDto, session: UserSession) {
    if (dto.scope === 'admin' && !this.authorization.isAdmin(session)) {
      throw new ForbiddenException('errors.forbidden');
    }

    const contentType = dto.contentType.toLowerCase();
    const isImage = (IMAGE_MIME_TYPES as readonly string[]).includes(
      contentType,
    );
    const isDocument = (DOCUMENT_MIME_TYPES as readonly string[]).includes(
      contentType,
    );

    if (!isImage && !isDocument) {
      throw new BadRequestException(
        'Unsupported file type, upload an image, PDF, Word, Excel, or CSV file',
      );
    }

    const maxSize = isImage ? MAX_IMAGE_SIZE_BYTES : MAX_DOCUMENT_SIZE_BYTES;
    if (dto.size !== undefined && dto.size > maxSize) {
      throw new BadRequestException(
        `File must be smaller than ${maxSize / (1024 * 1024)}MB`,
      );
    }

    const folder =
      dto.folder
        .toLowerCase()
        .replace(/[^a-z0-9/-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^\/+|\/+$/g, '')
        .split('/')
        .slice(0, 3)
        .join('/') || 'misc';

    return this.storage.presignPut({
      scope: dto.scope,
      folder,
      contentType: dto.contentType,
      fileName: dto.fileName,
    });
  }
}
