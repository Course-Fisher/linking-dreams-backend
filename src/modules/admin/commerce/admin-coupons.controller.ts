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
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { CouponsService } from '@modules/commerce/coupons/coupons.service';
import { CreateCouponDto } from '@modules/commerce/coupons/dto/create-coupon.dto';
import { UpdateCouponDto } from '@modules/commerce/coupons/dto/update-coupon.dto';
import { CouponsQueryDto } from '@modules/commerce/coupons/dto/coupons-query.dto';

@Controller('admin/coupons')
export class AdminCouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post()
  @MemberHasPermission({ permissions: { coupons: ['create'] } })
  create(@Body() dto: CreateCouponDto, @Session() session: UserSession) {
    return this.couponsService.create(dto, session.user.id);
  }

  @Get()
  @MemberHasPermission({ permissions: { coupons: ['read'] } })
  findAll(@Query() query: CouponsQueryDto) {
    return this.couponsService.findAllForAdmin(query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { coupons: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { coupons: ['update'] } })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCouponDto) {
    return this.couponsService.update(id, dto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { coupons: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.remove(id);
  }
}
