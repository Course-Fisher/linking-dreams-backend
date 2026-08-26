import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { TransactionsService } from './transactions.service';
import { TransactionsController } from './transactions.controller';
import { AdminTransactionsController } from './admin-transactions.controller';
import { InstructorTransactionsController } from './instructor-transactions.controller';

@Module({
  imports: [LedgerModule],
  controllers: [
    TransactionsController,
    AdminTransactionsController,
    InstructorTransactionsController,
  ],
  providers: [TransactionsService],
  exports: [TransactionsService],
})
export class TransactionsModule {}
