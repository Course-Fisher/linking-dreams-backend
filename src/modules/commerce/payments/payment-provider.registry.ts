import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import {
  PAYMENT_PROVIDERS,
  type PaymentProvider,
  type PaymentProviderKey,
} from './providers/payment-provider.interface';

@Injectable()
export class PaymentProviderRegistry {
  private readonly providers: Map<PaymentProviderKey, PaymentProvider>;

  constructor(@Inject(PAYMENT_PROVIDERS) providers: PaymentProvider[]) {
    this.providers = new Map(providers.map((p) => [p.key, p]));
  }

  get(key: string): PaymentProvider {
    const provider = this.providers.get(key as PaymentProviderKey);
    if (!provider) {
      throw new BadRequestException(`Unsupported payment provider: ${key}`);
    }
    return provider;
  }
}
