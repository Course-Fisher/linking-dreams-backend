import { Inject, Injectable } from '@nestjs/common';
import { UploadApiOptions, v2 as Cloudinary } from 'cloudinary';
import { Readable } from 'stream';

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
          });
        },
      );

      const readable = new Readable();
      readable.push(file.buffer);
      readable.push(null);
      readable.pipe(uploadStream);
    });
  }

  async delete(publicId: string): Promise<void> {
    await this.cloudinary.uploader.destroy(publicId);
  }

  signUrl(publicId: string, options?: { expiresIn?: number }): string {
    const expiresIn = options?.expiresIn ?? 3600;
    const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
    const signature = this.cloudinary.utils.api_sign_request(
      {
        public_id: publicId,
        timestamp: expiresAt,
      },
      this.cloudinary.config().api_secret!,
    );

    const transformed = `https://res.cloudinary.com/${this.cloudinary.config().cloud_name}/image/authenticated/v1/${publicId}`;
    return `${transformed}?signature=${signature}&timestamp=${expiresAt}&expires_at=${expiresAt}`;
  }
}
