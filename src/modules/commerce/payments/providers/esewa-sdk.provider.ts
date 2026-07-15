import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  InitiatedPayment,
  PaymentProvider,
  PaymentVerification,
} from './payment-provider.interface';
import { settleUnresolved } from './session-window';

const SDK_TEST_DEFAULTS = {
  clientId: 'JB0BBQ4aD0UqIThFJwAKBgAXEUkEGQUBBAwdOgABHD4DChwUAB0R',
  secretId: 'BhwIWQQADhIYSxILExMcAgFXFhcOBwAKBgAXEQ==',
  verifyUrl: 'https://rc.esewa.com.np/mobile/transaction',
} as const;

interface SdkVerifyEntry {
  productId?: string;
  totalAmount?: string;
  transactionDetails?: {
    status?: string;
    referenceId?: string;
    date?: string;
  };
}

type SdkVerifyResponse = SdkVerifyEntry[] | { message?: unknown };

@Injectable()
export class EsewaSdkProvider implements PaymentProvider {
  readonly key = 'esewa_sdk' as const;
  private readonly logger = new Logger(EsewaSdkProvider.name);

  private readonly environment: 'test' | 'live';
  private readonly clientId: string;
  private readonly secretId: string;
  private readonly verifyUrl: string;
  private readonly merchantId: string;
  private readonly merchantSecret: string;

  constructor(config: ConfigService) {
    this.environment =
      config.get<string>('ESEWA_SDK_ENVIRONMENT') === 'live' ? 'live' : 'test';
    this.clientId =
      config.get<string>('ESEWA_SDK_CLIENT_ID') ?? SDK_TEST_DEFAULTS.clientId;
    this.secretId =
      config.get<string>('ESEWA_SDK_SECRET_ID') ?? SDK_TEST_DEFAULTS.secretId;
    this.verifyUrl =
      config.get<string>('ESEWA_SDK_VERIFY_URL') ??
      (this.environment === 'live'
        ? 'https://esewa.com.np/mobile/transaction'
        : SDK_TEST_DEFAULTS.verifyUrl);

    this.merchantId =
      config.get<string>('ESEWA_SDK_MERCHANT_ID') ?? this.clientId;
    this.merchantSecret =
      config.get<string>('ESEWA_SDK_MERCHANT_SECRET') ?? this.secretId;

    if (
      this.environment === 'live' &&
      this.clientId === SDK_TEST_DEFAULTS.clientId
    ) {
      this.logger.warn(
        'ESEWA_SDK_ENVIRONMENT=live but ESEWA_SDK_CLIENT_ID/SECRET_ID are eSewa test credentials, real payments will not verify.',
      );
    }
  }

  private normalizeAmount(amount: string): string {
    return Number(amount).toString();
  }

  buildRequest(ctx: {
    providerRef: string;
    amount: string;
    productName: string;
  }): InitiatedPayment {
    return {
      kind: 'sdk',
      provider: this.key,
      config: {
        environment: this.environment,
        clientId: this.clientId,
        secretId: this.secretId,
        productId: ctx.providerRef,
        productName: ctx.productName,
        productPrice: this.normalizeAmount(ctx.amount),
      },
    };
  }

  async verify(ctx: {
    providerRef: string;
    amount: string;
    createdAt: Date;
  }): Promise<PaymentVerification> {
    const total = this.normalizeAmount(ctx.amount);

    const url =
      `${this.verifyUrl}?productId=${encodeURIComponent(ctx.providerRef)}` +
      `&amount=${encodeURIComponent(total)}`;

    let data: SdkVerifyResponse;
    try {
      const res = await fetch(url, {
        headers: {
          merchantId: this.merchantId,
          merchantSecret: this.merchantSecret,
          'Content-Type': 'application/json',
        },
      });
      if (!res.ok) {
        throw new Error(`eSewa SDK verification returned ${res.status}`);
      }
      data = await res.json();
    } catch (error) {
      this.logger.error(
        `eSewa SDK verification failed for ${ctx.providerRef}`,
        error as Error,
      );
      throw new ServiceUnavailableException(
        'Could not verify payment with eSewa. Please try again shortly.',
      );
    }

    const entry = Array.isArray(data) ? data[0] : undefined;
    const details = entry?.transactionDetails;
    if (!details?.status) {
      return { status: settleUnresolved(ctx.createdAt), raw: data };
    }

    if (details.status === 'COMPLETE') {
      if (Number(entry?.totalAmount) !== Number(total)) {
        this.logger.error(
          `eSewa SDK amount mismatch for ${ctx.providerRef}: billed ${total}, gateway reported ${entry?.totalAmount}`,
        );
        return { status: 'failed', raw: data };
      }

      return {
        status: 'completed',
        providerTxnId: details.referenceId,
        raw: data,
      };
    }

    if (details.status === 'PENDING' || details.status === 'AMBIGUOUS') {
      return { status: 'pending', raw: data };
    }

    return { status: 'failed', raw: data };
  }

  parseCallback(): { providerRef: string | null } {
    return { providerRef: null };
  }
}
