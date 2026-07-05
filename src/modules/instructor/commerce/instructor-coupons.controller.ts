import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { CouponsService } from '../../commerce/coupons/coupons.service';
import { CouponsQueryDto } from '../../commerce/coupons/dto/coupons-query.dto';
import { InstructorContextService } from '../../../common/shared/instructor-context.service';

@Controller('instructor/coupons')
export class InstructorCouponsController {
  constructor(
    private readonly couponsService: CouponsService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { coupons: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: CouponsQueryDto,
  ) {
    const instructorId =
      await this.instructorContext.resolveInstructorId(session);
    return this.couponsService.findAllForInstructor(instructorId, query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { coupons: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.findOneForAdmin(id);
  }
}
