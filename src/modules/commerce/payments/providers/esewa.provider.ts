import { createHmac } from 'node:crypto';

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

const SIGNED_FIELD_NAMES = 'total_amount,transaction_uuid,product_code';

const ESEWA_TEST_DEFAULTS = {
  productCode: 'EPAYTEST',
  secretKey: '8gBm/:&EnhH.1/q',
  formUrl: 'https://rc-epay.esewa.com.np/api/epay/main/v2/form',
  statusUrl: 'https://rc.esewa.com.np/api/epay/transaction/status/',
} as const;

@Injectable()
export class EsewaProvider implements PaymentProvider {
  readonly key = 'esewa' as const;
  private readonly logger = new Logger(EsewaProvider.name);

  private readonly productCode: string;
  private readonly secretKey: string;
  private readonly formUrl: string;
  private readonly statusUrl: string;
  private readonly successUrl: string;
  private readonly failureUrl: string;

  constructor(config: ConfigService) {
    this.productCode =
      config.get<string>('ESEWA_PRODUCT_CODE') ??
      ESEWA_TEST_DEFAULTS.productCode;
    this.secretKey =
      config.get<string>('ESEWA_SECRET_KEY') ?? ESEWA_TEST_DEFAULTS.secretKey;
    this.formUrl =
      config.get<string>('ESEWA_FORM_URL') ?? ESEWA_TEST_DEFAULTS.formUrl;
    this.statusUrl =
      config.get<string>('ESEWA_STATUS_URL') ?? ESEWA_TEST_DEFAULTS.statusUrl;

    const base = (
      config.get<string>('BETTER_AUTH_URL') ?? 'http://localhost:3001'
    ).replace(/\/$/, '');
    this.successUrl = `${base}/payments/esewa/success`;
    this.failureUrl = `${base}/payments/esewa/failure`;
  }

  private normalizeAmount(amount: string): string {
    return Number(amount).toString();
  }

  private sign(message: string): string {
    return createHmac('sha256', this.secretKey)
      .update(message)
      .digest('base64');
  }

  buildRequest(ctx: {
    providerRef: string;
    amount: string;
    platform?: 'web' | 'app';
  }): InitiatedPayment {
    const total = this.normalizeAmount(ctx.amount);
    const message = `total_amount=${total},transaction_uuid=${ctx.providerRef},product_code=${this.productCode}`;

    const suffix = ctx.platform === 'web' ? '/web' : '';

    return {
      kind: 'form',
      provider: this.key,
      method: 'POST',
      url: this.formUrl,
      fields: {
        amount: total,
        tax_amount: '0',
        total_amount: total,
        transaction_uuid: ctx.providerRef,
        product_code: this.productCode,
        product_service_charge: '0',
        product_delivery_charge: '0',
        success_url: `${this.successUrl}${suffix}`,
        failure_url: `${this.failureUrl}${suffix}`,
        signed_field_names: SIGNED_FIELD_NAMES,
        signature: this.sign(message),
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
      `${this.statusUrl}?product_code=${encodeURIComponent(this.productCode)}` +
      `&total_amount=${encodeURIComponent(total)}` +
      `&transaction_uuid=${encodeURIComponent(ctx.providerRef)}`;

    let data: {
      status?: string;
      ref_id?: string;
      total_amount?: number | string;
      product_code?: string;
    };
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`eSewa status check returned ${res.status}`);
      }
      data = await res.json();
    } catch (error) {
      this.logger.error(
        `eSewa status check failed for ${ctx.providerRef}`,
        error as Error,
      );
      throw new ServiceUnavailableException(
        'Could not verify payment with eSewa. Please try again shortly.',
      );
    }

    const amountMatches = Number(data.total_amount) === Number(total);
    const codeMatches = data.product_code === this.productCode;

    if (data.status === 'COMPLETE' && amountMatches && codeMatches) {
      return { status: 'completed', providerTxnId: data.ref_id, raw: data };
    }

    if (data.status === 'PENDING' || data.status === 'AMBIGUOUS') {
      return { status: 'pending', raw: data };
    }

    if (data.status === 'NOT_FOUND') {
      return { status: settleUnresolved(ctx.createdAt), raw: data };
    }

    return { status: 'failed', raw: data };
  }

  parseCallback(query: Record<string, string>): { providerRef: string | null } {
    if (!query.data) return { providerRef: null };
    try {
      const decoded = JSON.parse(
        Buffer.from(query.data, 'base64').toString('utf8'),
      ) as { transaction_uuid?: string };
      return { providerRef: decoded.transaction_uuid ?? null };
    } catch {
      return { providerRef: null };
    }
  }
}
