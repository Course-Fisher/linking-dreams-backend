import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { CloudinaryService } from '../../../common/cloudinary/cloudinary.service';
import { DocumentsService } from '../../../common/shared/documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';

const SIGNED_URL_TTL_SECONDS = 3600;
const MAX_FILES_PER_GROUP = 4;
const OWNER_TYPE = 'instructor_profile';

@Injectable()
export class InstructorDocumentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly cloudinary: CloudinaryService,
    private readonly documentsService: DocumentsService,
  ) {}

  async resolveProfileId(session: UserSession): Promise<number> {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, session.user.id),
      columns: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('Instructor profile not found');
    }
    return profile.id;
  }

  private signGroup<
    G extends { files: { url: string; cloudinaryPublicId: string | null }[] },
  >(group: G) {
    return {
      ...group,
      files: group.files.map((file) => ({
        ...file,
        downloadUrl: file.cloudinaryPublicId
          ? this.cloudinary.signUrl(file.cloudinaryPublicId, {
              expiresIn: SIGNED_URL_TTL_SECONDS,
            })
          : file.url,
      })),
    };
  }

  async findByProfile(profileId: number) {
    return this.documentsService.findManyByOwner(OWNER_TYPE, profileId);
  }

  async findSignedGroups(profileId: number) {
    const groups = await this.findByProfile(profileId);
    return groups.map((group) => this.signGroup(group));
  }

  async findSignedGroup(groupId: number, profileId: number) {
    const group = await this.documentsService.findGroupById(
      groupId,
      OWNER_TYPE,
      profileId,
    );
    return this.signGroup(group);
  }

  async uploadDocument(
    profileId: number,
    dto: CreateDocumentDto,
    file?: Express.Multer.File,
  ) {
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

    return this.createFile(profileId, {
      name: dto.name,
      url,
      cloudinaryPublicId,
    });
  }

  async createFile(
    profileId: number,
    input: { name: string; url: string; cloudinaryPublicId?: string },
  ) {
    const existing = await this.documentsService.findByOwnerAndName(
      OWNER_TYPE,
      profileId,
      input.name,
    );
    if (existing && existing.files.length >= MAX_FILES_PER_GROUP) {
      throw new BadRequestException(
        `Maximum ${MAX_FILES_PER_GROUP} files allowed per document group`,
      );
    }

    return this.documentsService.appendFileToGroup(
      OWNER_TYPE,
      profileId,
      input.name,
      { url: input.url, cloudinaryPublicId: input.cloudinaryPublicId },
    );
  }

  async getDownloadUrl(fileId: string, profileId: number) {
    const groups = await this.findByProfile(profileId);
    for (const group of groups) {
      const file = group.files.find((f) => f.id === fileId);
      if (file) {
        if (!file.cloudinaryPublicId) {
          return { url: file.url };
        }
        return {
          url: this.cloudinary.signUrl(file.cloudinaryPublicId, {
            expiresIn: SIGNED_URL_TTL_SECONDS,
          }),
          expiresAt: Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SECONDS,
        };
      }
    }
    throw new NotFoundException('Document file not found');
  }

  async removeGroupWithAssets(groupId: number, profileId: number) {
    const group = await this.documentsService.deleteGroupById(
      groupId,
      OWNER_TYPE,
      profileId,
    );

    await Promise.allSettled(
      group.files
        .filter((f) => f.cloudinaryPublicId)
        .map((f) => this.cloudinary.delete(f.cloudinaryPublicId!)),
    );

    return { success: true };
  }

  async removeFileWithAsset(
    groupId: number,
    fileId: string,
    profileId: number,
  ) {
    const file = await this.documentsService.removeFileFromGroup(
      groupId,
      fileId,
      OWNER_TYPE,
      profileId,
    );

    if (file.cloudinaryPublicId) {
      await this.cloudinary.delete(file.cloudinaryPublicId).catch(() => {});
    }

    return { success: true };
  }
}
