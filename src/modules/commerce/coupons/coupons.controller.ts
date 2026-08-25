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
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { PermissionGuard } from '@shared/permission.guard';
import { CouponsService } from './coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { CouponsQueryDto } from './dto/coupons-query.dto';

@ApiExcludeController()
@Controller('coupons')
@UseGuards(PermissionGuard)
export class CouponsController {
  constructor(
    private readonly couponsService: CouponsService,
    private readonly authorizationService: AuthorizationService,
    private readonly memberScope: MemberScopeService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { coupons: ['create'] } })
  create(@Body() dto: CreateCouponDto, @Session() session: UserSession) {
    return this.couponsService.create(dto, session.user.id);
  }

  @Get()
  @RequirePermission({ coupons: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: CouponsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.couponsService.findAllForAdmin({
        ...query,
        scopedCourseIds: this.memberScope.courseIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
    }
    const instructorId =
      this.instructorContext.resolveInstructorId(session);
    return this.couponsService.findAllForInstructor(instructorId, query);
  }

  @Get(':id')
  @RequirePermission({ coupons: ['read'] })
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
