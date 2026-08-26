import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { InstructorContextService } from '@shared/instructor-context.service';
import { PermissionGuard } from '@shared/permission.guard';
import { CouponsService } from './coupons.service';
import { CouponsQueryDto } from './dto/coupons-query.dto';

@ApiExcludeController()
@Controller('instructor/coupons')
@UseGuards(PermissionGuard)
export class InstructorCouponsController {
  constructor(
    private readonly couponsService: CouponsService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @Get()
  @RequirePermission({ coupons: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: CouponsQueryDto,
  ) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    return this.couponsService.findAllForInstructor(instructorId, query);
  }

  @Get(':id')
  @RequirePermission({ coupons: ['read'] })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.findOneForAdmin(id);
  }
}
