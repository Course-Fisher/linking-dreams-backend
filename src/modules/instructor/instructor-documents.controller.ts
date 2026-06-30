import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Session,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type UserSession } from '@thallesp/nestjs-better-auth';

import { CreateDocumentDto } from '../content/documents/dto/create-document.dto';
import { InstructorDocumentsService } from '../content/documents/documents.service';

@Controller('instructor/onboarding/profile/documents')
export class InstructorDocumentsController {
  constructor(private readonly documentsService: InstructorDocumentsService) {}

  @Get()
  async findAll(@Session() session: UserSession) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.findSignedGroups(profileId);
  }

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateDocumentDto,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.uploadDocument(profileId, dto, file);
  }

  @Get('files/:fileId/download')
  async downloadFile(
    @Param('fileId', ParseIntPipe) fileId: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.getDownloadUrl(fileId, profileId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.findSignedGroup(id, profileId);
  }

  @Delete(':id')
  async removeGroup(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.removeGroupWithAssets(id, profileId);
  }

  @Delete(':groupId/files/:fileId')
  async removeFile(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('fileId', ParseIntPipe) fileId: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.removeFileWithAsset(
      groupId,
      fileId,
      profileId,
    );
  }
}
