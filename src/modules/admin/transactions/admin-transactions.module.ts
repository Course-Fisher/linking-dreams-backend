import { Module } from '@nestjs/common';
import { TransactionsModule } from '../../content/transactions/transactions.module';
import { AdminTransactionsController } from './admin-transactions.controller';

@Module({
  imports: [TransactionsModule],
  controllers: [AdminTransactionsController],
})
export class AdminTransactionsModule {}
