import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { ModuleQueriesService } from './module-queries.service';
import { CreateModuleQueryDto } from './dto/create-module-query.dto';
import { CreateQueryMessageDto } from './dto/create-query-message.dto';
import { ResolveModuleQueryDto } from './dto/resolve-module-query.dto';

@ApiTags('Module Queries')
@ApiBearerAuth()
@Controller()
export class ModuleQueriesController {
  constructor(private readonly moduleQueriesService: ModuleQueriesService) {}

  @Post('modules/:moduleId/queries')
  startOrContinue(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleQueryDto,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.startOrContinue(moduleId, dto, session);
  }

  @Get('modules/:moduleId/queries/mine')
  findMine(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.findMine(moduleId, session);
  }

  @ApiExcludeEndpoint()
  @Get('modules/:moduleId/queries')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.findAllForModule(moduleId, session);
  }

  @Get('module-queries/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.findOne(id, session);
  }

  @Post('module-queries/:id/messages')
  reply(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateQueryMessageDto,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.reply(id, dto, session);
  }

  @ApiExcludeEndpoint()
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
