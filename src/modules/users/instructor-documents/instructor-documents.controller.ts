import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Session,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { CreateDocumentDto } from './dto/create-document.dto';
import { SyncIdentityDocumentDto } from './dto/sync-identity-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { InstructorDocumentsService } from './instructor-documents.service';
import { AuditAction } from '@decorators/audit-action.decorator';
import { DOCUMENT_UPLOAD_OPTIONS } from '@utils/upload.util';

@ApiExcludeController()
@Controller('instructor-profiles/me/documents')
export class InstructorDocumentsController {
  constructor(private readonly documentsService: InstructorDocumentsService) {}

  @Get()
  async findAll(@Session() session: UserSession) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.findSignedGroups(profileId);
  }

  @Put('identity')
  @AuditAction({
    resource: 'instructor_documents',
    action: 'sync_identity',
    security: true,
  })
  async syncIdentity(
    @Body() dto: SyncIdentityDocumentDto,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.upsertIdentityDocument(profileId, dto);
  }

  @Post()
  @AuditAction({
    resource: 'instructor_documents',
    action: 'upload',
    security: true,
  })
  @UseInterceptors(FileInterceptor('file', DOCUMENT_UPLOAD_OPTIONS))
  async create(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: CreateDocumentDto,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.uploadDocument(profileId, dto, file);
  }

  @Get('files/:fileId/download')
  async downloadFile(
    @Param('fileId') fileId: string,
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

  @Patch(':id')
  @AuditAction({
    resource: 'instructor_documents',
    action: 'update',
    security: true,
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDocumentDto,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.updateGroup(id, profileId, dto);
  }

  @Delete(':id')
  @AuditAction({
    resource: 'instructor_documents',
    action: 'delete',
    security: true,
  })
  async removeGroup(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.documentsService.resolveProfileId(session);
    return this.documentsService.removeGroupWithAssets(id, profileId);
  }

  @Delete(':groupId/files/:fileId')
  @AuditAction({
    resource: 'instructor_documents',
    action: 'delete_file',
    idParam: 'fileId',
    security: true,
  })
  async removeFile(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('fileId') fileId: string,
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
