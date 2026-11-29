import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ModuleAttendanceService } from './module-attendance.service';
import { MarkModuleAttendanceDto } from './dto/mark-module-attendance.dto';

@ApiExcludeController()
@Controller('admin/modules/:moduleId/attendance')
export class AdminModuleAttendanceController {
  constructor(
    private readonly moduleAttendanceService: ModuleAttendanceService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getRoster(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.getRoster(moduleId, session);
  }

  @Put()
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  mark(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: MarkModuleAttendanceDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.mark(moduleId, dto, session, {
      allowClosed: true,
    });
  }
}
