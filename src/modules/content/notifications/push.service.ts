import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly messaging: Messaging | null;

  constructor(config: ConfigService) {
    const projectId = config.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = config.get<string>('FIREBASE_CLIENT_EMAIL');
    const privateKey = config.get<string>('FIREBASE_PRIVATE_KEY');

    if (!projectId || !clientEmail || !privateKey) {
      this.logger.warn(
        'FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY not set, push notifications disabled',
      );
      this.messaging = null;
      return;
    }

    const app =
      getApps()[0] ??
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey: privateKey.replace(/\\n/g, '\n'),
        }),
      });
    this.messaging = getMessaging(app);
  }

  async sendToTokens(
    tokens: string[],
    notification: { title: string; body: string },
  ): Promise<void> {
    if (!this.messaging || tokens.length === 0) return;

    try {
      const response = await this.messaging.sendEachForMulticast({
        tokens,
        notification,
      });
      this.logger.debug(
        `Push sent: ${response.successCount} succeeded, ${response.failureCount} failed`,
      );
    } catch (error) {
      this.logger.error('Failed to send push notification', error as Error);
    }
  }
}
