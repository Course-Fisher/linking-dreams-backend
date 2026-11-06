import { Controller, Get, Query } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ApiTags } from '@nestjs/swagger';

import { CustomerCareService } from './customer-care.service';
import { CustomerCareQueryDto } from './dto/customer-care-query.dto';

@ApiTags('Customer Care')
@Controller('customer-care')
export class CustomerCareController {
  constructor(private readonly customerCareService: CustomerCareService) {}

  @Get()
  @AllowAnonymous()
  findAll(@Query() query: CustomerCareQueryDto) {
    return this.customerCareService.findAllPublic(query);
  }
}
