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
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleAttendanceService } from './module-attendance.service';
import { MarkModuleAttendanceDto } from './dto/mark-module-attendance.dto';

@ApiTags('Module Attendance')
@ApiBearerAuth()
@Controller('modules/:moduleId/attendance')
@UseGuards(PermissionGuard)
export class ModuleAttendanceController {
  constructor(
    private readonly moduleAttendanceService: ModuleAttendanceService,
  ) {}

  @ApiExcludeEndpoint()
  @Get()
  @RequirePermission({ courses: ['read'] })
  getRoster(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAttendanceService.getRoster(moduleId, session);
  }

  @ApiExcludeEndpoint()
  @Put()
  @RequirePermission({ courses: ['update'] })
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
