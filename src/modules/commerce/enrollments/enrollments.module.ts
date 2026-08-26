import { Module } from '@nestjs/common';
import { EnrollmentsService } from './enrollments.service';
import { EnrollmentsController } from './enrollments.controller';
import { AdminEnrollmentsController } from './admin-enrollments.controller';
import { InstructorEnrollmentsController } from './instructor-enrollments.controller';
import { TransactionsModule } from '../transactions/transactions.module';
import { PaymentsModule } from '../payments/payments.module';
import { CouponsModule } from '../coupons/coupons.module';
import { ModuleProgressModule } from '@modules/live-classes/module-progress/module-progress.module';

@Module({
  imports: [
    TransactionsModule,
    PaymentsModule,
    CouponsModule,
    ModuleProgressModule,
  ],
  providers: [EnrollmentsService],
  controllers: [
    EnrollmentsController,
    AdminEnrollmentsController,
    InstructorEnrollmentsController,
  ],
  exports: [EnrollmentsService],
})
export class EnrollmentsModule {}
