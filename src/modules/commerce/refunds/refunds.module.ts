import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { RefundsService } from './refunds.service';
import { RefundsController } from './refunds.controller';
import { AdminRefundsController } from './admin-refunds.controller';
import { InstructorRefundsController } from './instructor-refunds.controller';

@Module({
  imports: [LedgerModule],
  controllers: [
    RefundsController,
    AdminRefundsController,
    InstructorRefundsController,
  ],
  providers: [RefundsService],
  exports: [RefundsService],
})
export class RefundsModule {}
