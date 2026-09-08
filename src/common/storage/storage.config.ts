import { S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';

export const STORAGE_CLIENT = 'STORAGE_CLIENT';
export const STORAGE_SIGNING_CLIENT = 'STORAGE_SIGNING_CLIENT';

function makeClient(config: ConfigService, endpoint: string): S3Client {
  return new S3Client({
    endpoint,
    region: config.get<string>('RUSTFS_REGION') ?? 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.get<string>('RUSTFS_ACCESS_KEY_ID') ?? '',
      secretAccessKey: config.get<string>('RUSTFS_SECRET_ACCESS_KEY') ?? '',
    },
  });
}

export const StorageClientProvider = {
  provide: STORAGE_CLIENT,
  useFactory: (config: ConfigService) => {
    const endpoint = config.get<string>('RUSTFS_ENDPOINT');
    if (!endpoint) throw new Error('RUSTFS_ENDPOINT is not set');
    return makeClient(config, endpoint);
  },
  inject: [ConfigService],
};

export const StorageSigningClientProvider = {
  provide: STORAGE_SIGNING_CLIENT,
  useFactory: (config: ConfigService) => {
    const endpoint =
      config.get<string>('RUSTFS_PUBLIC_ENDPOINT') ||
      config.get<string>('RUSTFS_ENDPOINT');
    if (!endpoint) throw new Error('RUSTFS_ENDPOINT is not set');
    return makeClient(config, endpoint);
  },
  inject: [ConfigService],
};
