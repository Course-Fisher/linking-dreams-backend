import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ModuleProgressService } from './module-progress.service';

@ApiExcludeController()
@Controller('admin/modules/:moduleId/progress')
export class AdminModuleProgressController {
  constructor(private readonly moduleProgressService: ModuleProgressService) {}

  @Get('summary')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getSummary(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleProgressService.getSummary(moduleId, session);
  }
}
