import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DOCUMENT_UPLOAD_OPTIONS } from '@utils/upload.util';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { ModuleQueriesService } from './module-queries.service';
import { CreateModuleQueryDto } from './dto/create-module-query.dto';
import { CreateQueryMessageDto } from './dto/create-query-message.dto';

@ApiTags('Module Queries')
@ApiBearerAuth()
@Controller()
export class ModuleQueriesController {
  constructor(private readonly moduleQueriesService: ModuleQueriesService) {}

  @Post('modules/:moduleId/queries')
  @UseInterceptors(FilesInterceptor('files', 10, DOCUMENT_UPLOAD_OPTIONS))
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

  @Get('module-queries/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.findOne(id, session);
  }

  @Post('module-queries/:id/messages')
  @UseInterceptors(FilesInterceptor('files', 10, DOCUMENT_UPLOAD_OPTIONS))
  reply(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateQueryMessageDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.moduleQueriesService.reply(id, dto, session, files);
  }
}
