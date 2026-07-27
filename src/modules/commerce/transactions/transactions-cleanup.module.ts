import { Module } from '@nestjs/common';
import { TransactionsCleanupService } from './transactions-cleanup.service';

@Module({
  providers: [TransactionsCleanupService],
})
export class TransactionsCleanupModule {}
