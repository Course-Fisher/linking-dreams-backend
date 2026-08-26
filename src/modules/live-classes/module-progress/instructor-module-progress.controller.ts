import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleProgressService } from './module-progress.service';

@ApiExcludeController()
@Controller('instructor/modules/:moduleId/progress')
@UseGuards(PermissionGuard)
export class InstructorModuleProgressController {
  constructor(private readonly moduleProgressService: ModuleProgressService) {}

  @Get('summary')
  @RequirePermission({ courses: ['read'] })
  getSummary(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleProgressService.getSummary(moduleId, session);
  }
}
