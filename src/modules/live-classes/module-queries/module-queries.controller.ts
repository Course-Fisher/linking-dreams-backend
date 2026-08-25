import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleQueriesService } from './module-queries.service';
import { CreateModuleQueryDto } from './dto/create-module-query.dto';
import { CreateQueryMessageDto } from './dto/create-query-message.dto';
import { ResolveModuleQueryDto } from './dto/resolve-module-query.dto';

@ApiTags('Module Queries')
@ApiBearerAuth()
@Controller()
@UseGuards(PermissionGuard)
export class ModuleQueriesController {
  constructor(private readonly moduleQueriesService: ModuleQueriesService) {}

  @Post('modules/:moduleId/queries')
  @UseInterceptors(FilesInterceptor('files', 10))
  startOrContinue(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleQueryDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.startOrContinue(
      moduleId,
      dto,
      session,
      files,
    );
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
  @RequirePermission({ courses: ['read'] })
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
  @UseInterceptors(FilesInterceptor('files', 10))
  reply(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateQueryMessageDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.reply(id, dto, session, files);
  }

  @ApiExcludeEndpoint()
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
