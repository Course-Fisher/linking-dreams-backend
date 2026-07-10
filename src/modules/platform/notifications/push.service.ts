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
      this.messaging = null;
      return;
    }

    try {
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
    } catch (error) {
      this.logger.warn(
        `Firebase credentials invalid, push notifications disabled: ${(error as Error).message}`,
      );
      this.messaging = null;
    }
  }

  async sendToTokens(
    tokens: string[],
    notification: { title: string; body: string },
  ): Promise<void> {
    if (!this.messaging || tokens.length === 0) return;

    try {
      await this.messaging.sendEachForMulticast({
        tokens,
        notification,
      });
    } catch (error) {
      this.logger.error('Failed to send push notification', error as Error);
    }
  }
}
