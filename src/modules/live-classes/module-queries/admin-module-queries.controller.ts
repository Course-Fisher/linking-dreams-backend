import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ModuleQueriesService } from './module-queries.service';
import { ResolveModuleQueryDto } from './dto/resolve-module-query.dto';

@ApiExcludeController()
@Controller('admin')
export class AdminModuleQueriesController {
  constructor(private readonly moduleQueriesService: ModuleQueriesService) {}

  @Get('modules/:moduleId/queries')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.findAllForModule(moduleId, session);
  }

  @Patch('module-queries/:id/resolve')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  resolve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveModuleQueryDto,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.resolve(id, dto.isResolved, session);
  }
}
