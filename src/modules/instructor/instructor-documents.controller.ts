import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Session,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type UserSession } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Inject } from '@nestjs/common';

import { DATABASE_CONNECTION } from '../../common/database/database-connection';
import { schema } from '../../common/database/schema';
import { CloudinaryService } from '../../common/cloudinary/cloudinary.service';
import { AuthorizationService } from '../../common/shared/authorization.service';
import { CreateDocumentDto } from '../content/documents/dto/create-document.dto';
import { InstructorDocumentsService } from '../content/documents/documents.service';

@Controller('instructor/onboarding/profile/documents')
export class InstructorDocumentsController {
  constructor(
    private readonly documentsService: InstructorDocumentsService,
    private readonly cloudinary: CloudinaryService,
    private readonly authorization: AuthorizationService,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  private async getProfileId(session: UserSession) {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, session.user.id),
      columns: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }
    return profile.id;
  }

  private signGroup(
    group: Awaited<ReturnType<InstructorDocumentsService['findGroup']>>,
  ) {
    return {
      ...group,
      files: group.files.map((file) => ({
        ...file,
        downloadUrl: file.cloudinaryPublicId
          ? this.cloudinary.signUrl(file.cloudinaryPublicId, {
              expiresIn: 3600,
            })
          : file.url,
      })),
    };
  }

  @Get()
  async findAll(@Session() session: UserSession) {
    const profileId = await this.getProfileId(session);
    const groups = await this.documentsService.findByProfile(profileId);
    return groups.map((g) => this.signGroup(g));
  }

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateDocumentDto,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);

    let cloudinaryPublicId: string | undefined;
    let url = '';

    if (file) {
      const result = await this.cloudinary.upload(
        file,
        'instructor-documents',
        { type: 'authenticated' },
      );
      cloudinaryPublicId = result.publicId;
      url = result.secureUrl;
    }

    return this.documentsService.createFile(profileId, {
      name: dto.name,
      url,
      cloudinaryPublicId,
    });
  }

  @Get('files/:fileId/download')
  async downloadFile(
    @Param('fileId', ParseIntPipe) fileId: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);
    const file = await this.documentsService.findFile(fileId, profileId);

    if (!file.cloudinaryPublicId) {
      return { url: file.url };
    }

    return {
      url: this.cloudinary.signUrl(file.cloudinaryPublicId, {
        expiresIn: 3600,
      }),
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    };
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);
    const group = await this.documentsService.findGroup(id, profileId);
    return this.signGroup(group);
  }

  @Delete(':id')
  async removeGroup(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);
    const group = await this.documentsService.removeGroup(id, profileId);

    await Promise.allSettled(
      group.files
        .filter((f) => f.cloudinaryPublicId)
        .map((f) => this.cloudinary.delete(f.cloudinaryPublicId!)),
    );

    return { success: true };
  }

  @Delete(':groupId/files/:fileId')
  async removeFile(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('fileId', ParseIntPipe) fileId: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);
    const group = await this.documentsService.findGroup(groupId, profileId);
    if (!group.files.some((f) => f.id === fileId)) {
      throw new NotFoundException('File not found in this group');
    }

    const file = await this.documentsService.removeFile(fileId, profileId);
    if (file.cloudinaryPublicId) {
      await this.cloudinary.delete(file.cloudinaryPublicId).catch(() => {});
    }

    return { success: true };
  }
}
