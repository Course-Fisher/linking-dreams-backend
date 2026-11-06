import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { CustomerCareService } from './customer-care.service';
import { CreateCustomerCareContactDto } from './dto/create-customer-care-contact.dto';
import { CustomerCareQueryDto } from './dto/customer-care-query.dto';
import { UpdateCustomerCareContactDto } from './dto/update-customer-care-contact.dto';

@ApiExcludeController()
@Controller('admin/customer-care')
export class AdminCustomerCareController {
  constructor(private readonly customerCareService: CustomerCareService) {}

  @Get()
  @MemberHasPermission({ permissions: { settings: ['read'] } })
  findAll(@Query() query: CustomerCareQueryDto) {
    return this.customerCareService.findAllForAdmin(query);
  }

  @Post()
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  create(@Body() dto: CreateCustomerCareContactDto) {
    return this.customerCareService.create(dto);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  reorder(@Body() dto: ReorderDto) {
    return this.customerCareService.reorder(dto.orders);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { settings: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.customerCareService.findOne(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCustomerCareContactDto,
  ) {
    return this.customerCareService.update(id, dto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.customerCareService.remove(id);
  }
}
