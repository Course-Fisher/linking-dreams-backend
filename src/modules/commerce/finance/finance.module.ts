import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { AdminFinanceController } from './admin-finance.controller';
import { InstructorFinanceController } from './instructor-finance.controller';
import { FinanceService } from './finance.service';

@Module({
  imports: [LedgerModule],
  controllers: [AdminFinanceController, InstructorFinanceController],
  providers: [FinanceService],
  exports: [FinanceService],
})
export class FinanceModule {}
