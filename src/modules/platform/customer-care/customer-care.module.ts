import { Module } from '@nestjs/common';
import { CustomerCareController } from './customer-care.controller';
import { AdminCustomerCareController } from './admin-customer-care.controller';
import { CustomerCareService } from './customer-care.service';

@Module({
  controllers: [CustomerCareController, AdminCustomerCareController],
  providers: [CustomerCareService],
  exports: [CustomerCareService],
})
export class CustomerCareModule {}
