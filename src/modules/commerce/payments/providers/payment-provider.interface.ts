export type PaymentProviderKey = 'esewa' | 'esewa_sdk';

export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');

export interface InitiatedFormPayment {
  kind: 'form';
  provider: PaymentProviderKey;
  method: 'GET' | 'POST';
  url: string;
  fields: Record<string, string>;
}

export interface InitiatedSdkPayment {
  kind: 'sdk';
  provider: PaymentProviderKey;
  config: {
    environment: 'test' | 'live';
    clientId: string;
    secretId: string;
    productId: string;
    productName: string;
    productPrice: string;
  };
}

export type InitiatedPayment = InitiatedFormPayment | InitiatedSdkPayment;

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
    productName: string;
    platform?: 'web' | 'app';
  }): InitiatedPayment | Promise<InitiatedPayment>;

  verify(ctx: {
    providerRef: string;
    amount: string;
    createdAt: Date;
  }): Promise<PaymentVerification>;

  parseCallback(query: Record<string, string>): { providerRef: string | null };
}
