import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { TransactionsService } from '../transactions/transactions.service';
import { PaymentProviderRegistry } from './payment-provider.registry';
import { InitiatedPayment } from './providers/payment-provider.interface';

export interface PaymentStatusResult {
  providerRef: string;
  payment: { status: string; providerTxnId: string | null };
  transaction: { id: number; status: string };
  accessGranted: boolean;
}

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly registry: PaymentProviderRegistry,
    private readonly transactionsService: TransactionsService,
  ) {}

  async initiate(
    transactionId: number,
    providerKey: string,
    session: UserSession,
    platform?: 'web' | 'app',
  ): Promise<InitiatedPayment> {
    const provider = this.registry.get(providerKey);

    const transaction = await this.database.query.transactions.findFirst({
      columns: { id: true, studentId: true, amount: true, status: true },
      where: eq(schema.transactions.id, transactionId),
      with: { course: { columns: { title: true } } },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }
    if (transaction.studentId !== session.user.id) {
      throw new ForbiddenException(
        'You can only pay for your own transactions',
      );
    }
    if (transaction.status !== 'pending') {
      throw new ConflictException('Transaction is not awaiting payment');
    }

    const providerRef = this.generateRef(provider.key, transaction.id);

    await this.database.insert(schema.payments).values({
      transactionId: transaction.id,
      provider: provider.key,
      providerRef,
      amount: transaction.amount,
      status: 'initiated',
    });

    return provider.buildRequest({
      providerRef,
      amount: transaction.amount,
      transactionId: transaction.id,
      productName: transaction.course?.title ?? `Order #${transaction.id}`,
      platform,
    });
  }

  async verifyByRef(
    providerRef: string,
    session?: UserSession,
  ): Promise<PaymentStatusResult> {
    const payment = await this.database.query.payments.findFirst({
      where: eq(schema.payments.providerRef, providerRef),
      with: {
        transaction: {
          columns: { id: true, studentId: true, amount: true, status: true },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    if (session && payment.transaction.studentId !== session.user.id) {
      throw new ForbiddenException('You can only view your own payments');
    }

    if (payment.transaction.status === 'completed') {
      return this.result(
        payment.providerRef,
        'completed',
        payment.providerTxnId,
        {
          id: payment.transaction.id,
          status: 'completed',
        },
      );
    }

    const provider = this.registry.get(payment.provider);
    const verification = await provider.verify({
      providerRef,
      amount: payment.amount,
      createdAt: payment.createdAt,
    });

    if (verification.status === 'completed') {
      await this.database
        .update(schema.payments)
        .set({
          status: 'completed',
          providerTxnId: verification.providerTxnId ?? null,
          rawResponse: verification.raw,
        })
        .where(eq(schema.payments.id, payment.id));

      const transaction = await this.transactionsService.completeFromGateway(
        payment.transaction.id,
        { providerTxnId: verification.providerTxnId },
      );

      return this.result(
        payment.providerRef,
        'completed',
        verification.providerTxnId ?? null,
        { id: transaction.id, status: transaction.status },
      );
    }

    if (verification.status === 'failed') {
      await this.database
        .update(schema.payments)
        .set({ status: 'failed', rawResponse: verification.raw })
        .where(eq(schema.payments.id, payment.id));
    }

    return this.result(payment.providerRef, verification.status, null, {
      id: payment.transaction.id,
      status: payment.transaction.status,
    });
  }

  async handleCallback(
    providerKey: string,
    query: Record<string, string>,
  ): Promise<PaymentStatusResult | null> {
    const provider = this.registry.get(providerKey);
    const { providerRef } = provider.parseCallback(query);
    if (!providerRef) return null;
    return this.verifyByRef(providerRef);
  }

  private result(
    providerRef: string,
    status: string,
    providerTxnId: string | null,
    transaction: { id: number; status: string },
  ): PaymentStatusResult {
    return {
      providerRef,
      payment: { status, providerTxnId },
      transaction,
      accessGranted: transaction.status === 'completed',
    };
  }

  private generateRef(providerKey: string, transactionId: number): string {
    const suffix = randomUUID().replace(/-/g, '').slice(0, 8);
    return `${providerKey.toUpperCase()}-${transactionId}-${suffix}`;
  }
}
