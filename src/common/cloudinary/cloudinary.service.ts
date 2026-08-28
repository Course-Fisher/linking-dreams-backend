import { Inject, Injectable } from '@nestjs/common';
import { UploadApiOptions, v2 as Cloudinary } from 'cloudinary';
import { Readable } from 'stream';

export type CloudinaryResourceType = 'image' | 'video' | 'raw';

function inferResourceType(publicId: string): CloudinaryResourceType {
  return /\.[a-z0-9]{1,8}$/i.test(publicId) ? 'raw' : 'image';
}

function normalizeFormat(format?: string | null): string | null {
  if (!format) return null;
  const cleaned = format.trim().replace(/^\./, '').toLowerCase();
  return /^[a-z0-9]{1,8}$/.test(cleaned) ? cleaned : null;
}

export function resolveAssetFormat(file: {
  url?: string | null;
  name?: string | null;
  mimeType?: string | null;
}): string | null {
  const fromUrl = file.url?.split('?')[0].match(/\.([a-z0-9]{1,8})$/i)?.[1];
  if (fromUrl) return normalizeFormat(fromUrl);

  const fromName = file.name?.match(/\.([a-z0-9]{1,8})$/i)?.[1];
  if (fromName) return normalizeFormat(fromName);

  const subtype = file.mimeType?.split('/')[1];
  return normalizeFormat(subtype === 'jpeg' ? 'jpg' : subtype);
}

@Injectable()
export class CloudinaryService {
  constructor(
    @Inject('CLOUDINARY') private readonly cloudinary: typeof Cloudinary,
  ) {}

  async upload(
    file: Express.Multer.File,
    folder: string,
    options?: { type?: 'upload' | 'authenticated' },
  ) {
    const uploadOptions: UploadApiOptions = {
      folder,
      resource_type: 'auto',
      type: options?.type ?? 'upload',
    };

    return new Promise<{
      publicId: string;
      url: string;
      secureUrl: string;
      resourceType: CloudinaryResourceType;
      format?: string;
      bytes?: number;
    }>((resolve, reject) => {
      const uploadStream = this.cloudinary.uploader.upload_stream(
        uploadOptions,
        (error, result) => {
          if (error || !result)
            return reject(
              error instanceof Error
                ? error
                : new Error(error?.message ?? 'Upload failed'),
            );
          resolve({
            publicId: result.public_id,
            url: result.url,
            secureUrl: result.secure_url,
            resourceType:
              (result.resource_type as CloudinaryResourceType | undefined) ??
              inferResourceType(result.public_id),
            format: result.format,
            bytes: result.bytes,
          });
        },
      );

      const readable = new Readable();
      readable.push(file.buffer);
      readable.push(null);
      readable.pipe(uploadStream);
    });
  }

  async delete(
    publicId: string,
    options?: {
      resourceType?: CloudinaryResourceType;
      type?: 'upload' | 'authenticated';
    },
  ): Promise<void> {
    await this.cloudinary.uploader.destroy(publicId, {
      resource_type: options?.resourceType ?? inferResourceType(publicId),
      type: options?.type ?? 'upload',
    });
  }

  signUrl(
    publicId: string,
    options?: {
      expiresIn?: number;
      resourceType?: CloudinaryResourceType;
      format?: string | null;
    },
  ): string {
    const resourceType = options?.resourceType ?? inferResourceType(publicId);
    const expiresAt = options?.expiresIn
      ? Math.floor(Date.now() / 1000) + options.expiresIn
      : undefined;
    const format =
      resourceType === 'raw' ? '' : (normalizeFormat(options?.format) ?? '');

    return this.cloudinary.utils.private_download_url(publicId, format, {
      resource_type: resourceType,
      type: 'authenticated',
      expires_at: expiresAt,
    });
  }
}
