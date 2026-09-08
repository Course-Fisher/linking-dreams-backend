import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import slugify from 'slugify';

import { STORAGE_CLIENT, STORAGE_SIGNING_CLIENT } from './storage.config';

export type StorageScope = 'public' | 'private' | 'admin';

export interface StoredObject {
  key: string;
  url: string;
}

export interface PresignedUpload {
  key: string;
  url: string;
  uploadUrl: string;
  expiresIn: number;
}

const PUT_URL_TTL_SECONDS = 300;
const GET_URL_TTL_SECONDS = 3600;

@Injectable()
export class StorageService {
  private readonly bucket: string;
  private readonly publicBaseUrl: string;

  constructor(
    @Inject(STORAGE_CLIENT) private readonly client: S3Client,
    @Inject(STORAGE_SIGNING_CLIENT) private readonly signingClient: S3Client,
    config: ConfigService,
  ) {
    this.bucket = config.get<string>('RUSTFS_BUCKET') ?? '';
    this.publicBaseUrl = (
      config.get<string>('RUSTFS_PUBLIC_URL') ?? ''
    ).replace(/\/+$/, '');
  }

  buildKey(scope: StorageScope, folder: string, originalName?: string): string {
    const ext = originalName ? extname(originalName).toLowerCase() : '';
    const base = originalName
      ? slugify(originalName.slice(0, originalName.length - ext.length), {
          lower: true,
          strict: true,
        }).slice(0, 80)
      : '';
    const name = base
      ? `${randomUUID()}-${base}${ext}`
      : `${randomUUID()}${ext}`;
    return `${scope}/${folder}/${name}`;
  }

  objectUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`;
  }

  keyFromUrl(urlOrKey: string): string {
    if (urlOrKey.startsWith(`${this.publicBaseUrl}/`)) {
      return urlOrKey.slice(this.publicBaseUrl.length + 1).split('?')[0];
    }
    return urlOrKey;
  }

  private isOwnRef(urlOrKey: string): boolean {
    return (
      urlOrKey.startsWith(`${this.publicBaseUrl}/`) ||
      /^(public|private|admin)\//.test(urlOrKey)
    );
  }

  async upload(
    file: Express.Multer.File,
    scope: StorageScope,
    folder: string,
  ): Promise<StoredObject> {
    const key = this.buildKey(scope, folder, file.originalname);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      }),
    );
    return { key, url: this.objectUrl(key) };
  }

  uploadPublic(
    file: Express.Multer.File,
    folder: string,
  ): Promise<StoredObject> {
    return this.upload(file, 'public', folder);
  }

  async uploadBatch(
    files: Express.Multer.File[],
    scope: StorageScope,
    folder: string,
  ): Promise<StoredObject[]> {
    const uploaded: StoredObject[] = [];
    for (const file of files) {
      uploaded.push(await this.upload(file, scope, folder));
    }
    return uploaded;
  }

  async presignPut(params: {
    scope: StorageScope;
    folder: string;
    contentType: string;
    fileName?: string;
  }): Promise<PresignedUpload> {
    const key = this.buildKey(params.scope, params.folder, params.fileName);
    const uploadUrl = await getSignedUrl(
      this.signingClient,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: params.contentType,
      }),
      { expiresIn: PUT_URL_TTL_SECONDS },
    );
    return {
      key,
      url: this.objectUrl(key),
      uploadUrl,
      expiresIn: PUT_URL_TTL_SECONDS,
    };
  }

  signUrl(
    urlOrKey: string | null | undefined,
    options: { ttlSeconds?: number; download?: string | boolean } = {},
  ): Promise<string> | string | null {
    if (!urlOrKey) return null;
    if (!this.isOwnRef(urlOrKey)) return urlOrKey;
    const key = this.keyFromUrl(urlOrKey);
    const disposition =
      typeof options.download === 'string'
        ? `attachment; filename="${options.download.replace(/"/g, '')}"`
        : options.download
          ? 'attachment'
          : undefined;
    return getSignedUrl(
      this.signingClient,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: disposition,
      }),
      { expiresIn: options.ttlSeconds ?? GET_URL_TTL_SECONDS },
    );
  }

  async delete(urlOrKey: string): Promise<void> {
    if (!this.isOwnRef(urlOrKey)) return;
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: this.keyFromUrl(urlOrKey),
      }),
    );
  }

  async getObjectBuffer(urlOrKey: string): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: this.keyFromUrl(urlOrKey),
      }),
    );
    return Buffer.from(await result.Body!.transformToByteArray());
  }
}
