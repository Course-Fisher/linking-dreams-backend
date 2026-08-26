import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleQueriesService } from './module-queries.service';
import { ResolveModuleQueryDto } from './dto/resolve-module-query.dto';

@ApiExcludeController()
@Controller('instructor')
@UseGuards(PermissionGuard)
export class InstructorModuleQueriesController {
  constructor(private readonly moduleQueriesService: ModuleQueriesService) {}

  @Get('modules/:moduleId/queries')
  @RequirePermission({ courses: ['read'] })
  findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.findAllForModule(moduleId, session);
  }

  @Patch('module-queries/:id/resolve')
  @RequirePermission({ courses: ['update'] })
  resolve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveModuleQueryDto,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.resolve(id, dto.isResolved, session);
  }
}
