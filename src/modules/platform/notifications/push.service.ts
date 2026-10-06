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

interface ServiceAccountJson {
  project_id: string;
  client_email: string;
  private_key: string;
}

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
      throw new Error(`no credential at ${SERVICE_ACCOUNT_PATH}`);
    }

    const raw = JSON.parse(
      readFileSync(SERVICE_ACCOUNT_PATH, 'utf-8'),
    ) as ServiceAccountJson;

    return {
      projectId: raw.project_id,
      clientEmail: raw.client_email,
      privateKey: raw.private_key,
    };
  }

  async sendToTokens(
    tokens: string[],
    notification: { title: string; body: string; imageUrl?: string },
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
