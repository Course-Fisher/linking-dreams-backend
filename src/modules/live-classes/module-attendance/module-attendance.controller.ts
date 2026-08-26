import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { ModuleAttendanceService } from './module-attendance.service';

@ApiTags('Module Attendance')
@ApiBearerAuth()
@Controller('modules/:moduleId/attendance')
export class ModuleAttendanceController {
  constructor(
    private readonly moduleAttendanceService: ModuleAttendanceService,
  ) {}

  @Get('me')
  getMine(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.getMine(moduleId, session);
  }
}
