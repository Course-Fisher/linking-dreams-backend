import { Module } from '@nestjs/common';
import { TransactionsModule } from '../../content/transactions/transactions.module';
import { InstructorTransactionsController } from './instructor-transactions.controller';

@Module({
  imports: [TransactionsModule],
  controllers: [InstructorTransactionsController],
})
export class InstructorTransactionsModule {}
