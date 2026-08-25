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
import { ModuleProgressService } from './module-progress.service';
import { UpdateModuleProgressDto } from './dto/update-module-progress.dto';

@ApiTags('Module Progress')
@ApiBearerAuth()
@Controller('modules/:moduleId/progress')
@UseGuards(PermissionGuard)
export class ModuleProgressController {
  constructor(private readonly moduleProgressService: ModuleProgressService) {}

  @Put()
  recordProgress(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: UpdateModuleProgressDto,
    @Session() session: UserSession,
  ) {
    return this.moduleProgressService.recordProgress(moduleId, dto, session);
  }

  @Get('me')
  getMine(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleProgressService.getMine(moduleId, session);
  }

  @ApiExcludeEndpoint()
  @Get('summary')
  @RequirePermission({ courses: ['read'] })
  getSummary(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleProgressService.getSummary(moduleId, session);
  }
}
