import { Module } from '@nestjs/common';

import { TransactionsModule } from '../transactions/transactions.module';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { PaymentProviderRegistry } from './payment-provider.registry';
import { EsewaProvider } from './providers/esewa.provider';
import { EsewaSdkProvider } from './providers/esewa-sdk.provider';
import { PAYMENT_PROVIDERS } from './providers/payment-provider.interface';

@Module({
  imports: [TransactionsModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    PaymentProviderRegistry,
    EsewaProvider,
    EsewaSdkProvider,
    {
      provide: PAYMENT_PROVIDERS,
      useFactory: (esewa: EsewaProvider, esewaSdk: EsewaSdkProvider) => [
        esewa,
        esewaSdk,
      ],
      inject: [EsewaProvider, EsewaSdkProvider],
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
