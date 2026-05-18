import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Session,
  UploadedFile,
  UseInterceptors,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles, type UserSession } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Inject } from '@nestjs/common';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { CloudinaryService } from '../../../common/cloudinary/cloudinary.service';
import { AuthorizationService } from '../../content/common/authorization.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { InstructorDocumentsService } from './documents.service';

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

  @Get()
  async findAll(@Session() session: UserSession) {
    const profileId = await this.getProfileId(session);
    const docs = await this.documentsService.findByProfile(profileId);
    return docs.map((doc) => {
      if (doc.cloudinaryPublicId) {
        return {
          ...doc,
          downloadUrl: this.cloudinary.signUrl(doc.cloudinaryPublicId, {
            expiresIn: 3600,
          }),
        };
      }
      return { ...doc, downloadUrl: doc.url };
    });
  }

  @Post()
  @Roles(['user', 'instructor'])
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateDocumentDto,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);

    let cloudinaryPublicId: string | undefined;
    let url = dto.url || '';
    const type = dto.type || file?.mimetype || 'unknown';

    if (file) {
      const result = await this.cloudinary.upload(
        file,
        'instructor-documents',
        {
          type: 'authenticated',
        },
      );
      cloudinaryPublicId = result.publicId;
      url = result.secureUrl;
    }

    return this.documentsService.create(profileId, {
      name: dto.name,
      url,
      type,
      cloudinaryPublicId,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);
    return this.documentsService.findOne(id, profileId);
  }

  @Get(':id/download')
  async download(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const doc = await this.database.query.instructorDocuments.findFirst({
      where: eq(schema.instructorDocuments.id, id),
      with: {
        profile: true,
      },
    });

    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    const isOwner = doc.profile.userId === session.user.id;
    if (!isOwner && !this.authorization.isAdmin(session)) {
      throw new ForbiddenException('Access denied');
    }

    if (!doc.cloudinaryPublicId) {
      return { url: doc.url };
    }

    const signedUrl = this.cloudinary.signUrl(doc.cloudinaryPublicId, {
      expiresIn: 3600,
    });

    return {
      url: signedUrl,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      name: doc.name,
      type: doc.type,
    };
  }

  @Patch(':id')
  @Roles(['user', 'instructor'])
  @UseInterceptors(FileInterceptor('file'))
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDocumentDto,
    @UploadedFile() file: Express.Multer.File,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);

    const updateData: Record<string, any> = {};

    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.type !== undefined) updateData.type = dto.type;

    if (file) {
      const result = await this.cloudinary.upload(
        file,
        'instructor-documents',
        {
          type: 'authenticated',
        },
      );
      updateData.url = result.secureUrl;
      updateData.cloudinaryPublicId = result.publicId;
    }

    if (dto.url !== undefined) updateData.url = dto.url;

    return this.documentsService.update(id, profileId, updateData);
  }

  @Delete(':id')
  @Roles(['user', 'instructor'])
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const profileId = await this.getProfileId(session);
    const doc = await this.documentsService.findOne(id, profileId);

    if (doc.cloudinaryPublicId) {
      await this.cloudinary.delete(doc.cloudinaryPublicId).catch(() => {});
    }

    return this.documentsService.remove(id, profileId);
  }
}
