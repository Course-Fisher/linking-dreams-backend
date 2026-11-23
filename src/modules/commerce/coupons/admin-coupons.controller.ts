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
import { ApiExcludeController } from '@nestjs/swagger';

import { MemberScopeService } from '@shared/member-scope.service';
import { CouponsService } from './coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { CouponsQueryDto } from './dto/coupons-query.dto';

@ApiExcludeController()
@Controller('admin/coupons')
export class AdminCouponsController {
  constructor(
    private readonly couponsService: CouponsService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { coupons: ['create'] } })
  async create(@Body() dto: CreateCouponDto, @Session() session: UserSession) {
    await this.memberScope.assertCoursesInScope(session, dto.courseIds ?? []);
    return this.couponsService.create(dto, session.user.id);
  }

  @Get()
  @MemberHasPermission({ permissions: { coupons: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: CouponsQueryDto,
  ) {
    return this.couponsService.findAllForAdmin({
      ...query,
      scopedCourseIds: this.memberScope.courseIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { coupons: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { coupons: ['update'] } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCouponDto,
    @Session() session: UserSession,
  ) {
    await this.memberScope.assertCoursesInScope(session, dto.courseIds ?? []);
    return this.couponsService.update(id, dto);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { coupons: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.remove(id);
  }
}
