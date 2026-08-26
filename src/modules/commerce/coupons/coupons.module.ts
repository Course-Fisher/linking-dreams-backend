import { Module } from '@nestjs/common';
import { AdminCouponsController } from './admin-coupons.controller';
import { InstructorCouponsController } from './instructor-coupons.controller';
import { CouponsService } from './coupons.service';

@Module({
  controllers: [AdminCouponsController, InstructorCouponsController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
