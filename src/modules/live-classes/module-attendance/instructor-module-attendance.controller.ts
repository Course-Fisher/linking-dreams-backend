import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleAttendanceService } from './module-attendance.service';
import { MarkModuleAttendanceDto } from './dto/mark-module-attendance.dto';

@ApiExcludeController()
@Controller('instructor/modules/:moduleId/attendance')
@UseGuards(PermissionGuard)
export class InstructorModuleAttendanceController {
  constructor(
    private readonly moduleAttendanceService: ModuleAttendanceService,
  ) {}

  @Get()
  @RequirePermission({ courses: ['read'] })
  getRoster(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.getRoster(moduleId, session);
  }

  @Put()
  @RequirePermission({ courses: ['update'] })
  mark(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: MarkModuleAttendanceDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.mark(moduleId, dto, session);
  }
}
