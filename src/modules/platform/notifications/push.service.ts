import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

const SERVICE_ACCOUNT_PATH = join(process.cwd(), 'secret.json');

const STATIC_SERVICE_ACCOUNT: ServiceAccount = {
  projectId: 'course-fisher-2f8f2',
  clientEmail:
    'firebase-adminsdk-fbsvc@course-fisher-2f8f2.iam.gserviceaccount.com',
  privateKey:
    '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC00vfiFQ8mUSgY\nfnWUXI2DqJdRZTf2sLHvjgr4hd9W5imLtyEj9DgJrRcffwdhiw34HP1QlqZc6Nqo\nI6p5DevLotqj0g969fS5UNAPwwScrMBHcStbxwz2d4e1dM6nzGx2jj2DB5yK8XzI\nONVph4uPelIZLqBGcX/oTDXFMaq31lOD2c40u6VP+oFRGwlyfjPZFawyBaxl1ESI\n7KFXOxCbSCmkKjJdk+/vJ/kAOQXk42PfQ6OiTBD02a2Y2YUDidbK3QixbsqwZf9k\naXaZ9Oh0zMWqxRUtizxjebny50FYWXwGf0obt4aCnrNCzX0bJStQ5T2Dr0agsxQy\nZUFxkrg7AgMBAAECggEACDRIPfBBqzXkcVQPhqc6Xn5gOzex9dXnhNx3f/Ym/3za\n5rVs4gI7Jqk9UtcDIThbbmX2Ulk7fByuixFvMyXgDHG7pNIrlKMjMuNJRWXOSEOI\nR9WJJ5Vc77PVqvR9Sdy7ERf8D31ha2ZwiG8Xs72MJfrhTbYxXHDa4lHO4L8TpVqX\nES11QUMTVajL1Kv3QfRlX3n9d/16OdUABv1vhyeWD0RQCl1CfzgCrdvLW4Dlw2fS\nVxuSwa19y/KNdSISYKLlJc6Af1vP9A2W9BWzaiQGKilPhZcZPiyCd7OJFQZb4KUA\ntsZG5Ku+ebWRWPgTq07BaPnlboYRvgV5V4+x3kklTQKBgQDb2cJagGe/oPLlKnBU\nnpQKVWN5FNNzRNFZjKqPD8go/xFQ/K2jxE313meh2UCoIdT7Xct+AR0QBtyyY8ST\n4sUOyrvz68alN8artcEHOR/vlL5EbUSensb4LEnaQgMaXcrjvisebCNcGU1Ry5Ut\nqfp8NrKc1eFSXfZNRkkn5tp2zQKBgQDSjnQNO9qgL456D4ZshAyoV3SltOXs6MXN\nq9mCR4Zt+Oe+H0KguSukEahYPuzkjwxdJb5pRxutgo5b3+63IDqIfSrppq3uS++b\n217TLLUXViLvtQhgaHnpimV8YGYIgFBnfIukyASBacmmH1Md3KlPLIJmyafgtadw\nAe5u3M8bJwKBgHtU/MfCcvE4fCp9FUkTMN9fKY96VGi8uWiwFdptsw70kCVLqqlN\nbaK5Yo+UDcaEPDPLWWXVgBVGlDZq65M+yudSagAbS3PSB1y6eI/xxu2jFt3SIoWN\ncvcz+TY8g/sdlL0QKKZHacq30v1I5OYaDg/yq156SY3ockzFWjLNOc8dAoGAVNIg\nPCiNhRRDYDaa32I+ux4oFo0ORubqsFT3VX080VaA/N0Y+Sg/RWP7njkTM2vQ/kEz\nOLP1mWtLsAVA5DKugcdynxePX7zldLLlu0p6VUFU553VFwlfe05OXdFzqR8PxPCu\nTJ5q+jtEiZB66j+3UPbMPV4lK+fh4MRWagC3yecCgYEApt7L3sUq3zb9xAE4kiSf\nKvltUrD7ycmbLSQ/ZJvIJEcWc8yFkocVzFZdRDAdgciIaLw1diW3lcea4bx5DD91\nn8arfMHwIHvl6qnWDa9SGDbnWzQlQJfq4EJ/ZXElfqArSHtjYH5zKubOUyy2TKbc\nRJxF2+FS4ADM5Yr3Bo8dKJo=\n-----END PRIVATE KEY-----\n',
};

export interface PushResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
}

const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

function summarise(codes: string[]): string {
  const counts = new Map<string, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  return [...counts]
    .map(([code, count]) => (count > 1 ? `${code} x${count}` : code))
    .join(', ');
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly messaging: Messaging | null;

  constructor() {
    try {
      const serviceAccount = this.loadServiceAccount();
      const app =
        getApps()[0] ?? initializeApp({ credential: cert(serviceAccount) });
      this.messaging = getMessaging(app);
    } catch (error) {
      this.logger.warn(
        `Firebase init failed, push notifications disabled: ${(error as Error).message}`,
      );
      this.messaging = null;
    }
  }

  private loadServiceAccount(): ServiceAccount {
    if (!existsSync(SERVICE_ACCOUNT_PATH)) {
      return STATIC_SERVICE_ACCOUNT;
    }

    const raw = JSON.parse(readFileSync(SERVICE_ACCOUNT_PATH, 'utf-8')) as {
      project_id: string;
      client_email: string;
      private_key: string;
    };

    return {
      projectId: raw.project_id,
      clientEmail: raw.client_email,
      privateKey: raw.private_key,
    };
  }

  async sendToTokens(
    tokens: string[],
    notification: { title: string; body: string },
    data?: Record<string, string>,
  ): Promise<PushResult> {
    if (!this.messaging) {
      this.logger.warn('Push skipped: Firebase is not initialised');
      return { successCount: 0, failureCount: 0, invalidTokens: [] };
    }
    if (tokens.length === 0) {
      return { successCount: 0, failureCount: 0, invalidTokens: [] };
    }

    try {
      const response = await this.messaging.sendEachForMulticast({
        tokens,
        notification,
        ...(data ? { data } : {}),
      });

      const invalidTokens: string[] = [];
      const failureCodes: string[] = [];

      response.responses.forEach((result, index) => {
        if (result.success) return;

        const code =
          (result.error as { code?: string } | undefined)?.code ?? 'unknown';
        failureCodes.push(code);
        if (DEAD_TOKEN_CODES.has(code)) invalidTokens.push(tokens[index]);
      });

      if (response.failureCount > 0) {
        this.logger.warn(
          `Push delivered to ${response.successCount}/${tokens.length} tokens; ` +
            `failures: ${summarise(failureCodes)}`,
        );
      }

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens,
      };
    } catch (error) {
      this.logger.error('Failed to send push notification', error as Error);
      return {
        successCount: 0,
        failureCount: tokens.length,
        invalidTokens: [],
      };
    }
  }
}
