export type PaymentProviderKey = 'esewa';

export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');

export interface InitiatedPayment {
  provider: PaymentProviderKey;
  method: 'GET' | 'POST';
  url: string;
  fields: Record<string, string>;
}

export interface PaymentVerification {
  status: 'completed' | 'failed' | 'pending';
  providerTxnId?: string;
  raw: unknown;
}

export interface PaymentProvider {
  readonly key: PaymentProviderKey;

  buildRequest(ctx: {
    providerRef: string;
    amount: string;
    transactionId: number;
    platform?: 'web' | 'app';
  }): InitiatedPayment | Promise<InitiatedPayment>;

  verify(ctx: {
    providerRef: string;
    amount: string;
  }): Promise<PaymentVerification>;

  parseCallback(query: Record<string, string>): { providerRef: string | null };
}
