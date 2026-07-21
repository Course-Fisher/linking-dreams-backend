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
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { ModuleAttendanceService } from './module-attendance.service';
import { MarkModuleAttendanceDto } from './dto/mark-module-attendance.dto';

@ApiTags('Module Attendance')
@ApiBearerAuth()
@Controller('modules/:moduleId/attendance')
export class ModuleAttendanceController {
  constructor(
    private readonly moduleAttendanceService: ModuleAttendanceService,
  ) {}

  @ApiExcludeEndpoint()
  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getRoster(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.getRoster(moduleId, session);
  }

  @ApiExcludeEndpoint()
  @Put()
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  mark(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: MarkModuleAttendanceDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.mark(moduleId, dto, session);
  }

  @Get('me')
  getMine(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.getMine(moduleId, session);
  }
}
