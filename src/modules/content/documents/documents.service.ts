import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, count, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { CloudinaryService } from '../../../common/cloudinary/cloudinary.service';
import { CreateDocumentDto } from './dto/create-document.dto';

interface CreateFileInput {
  name: string;
  url: string;
  cloudinaryPublicId?: string | null;
}

const SIGNED_URL_TTL_SECONDS = 3600;

@Injectable()
export class InstructorDocumentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly cloudinary: CloudinaryService,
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
    G extends {
      files: { url: string; cloudinaryPublicId: string | null }[];
    },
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

  async findSignedGroups(profileId: number) {
    const groups = await this.findByProfile(profileId);
    return groups.map((group) => this.signGroup(group));
  }

  async findSignedGroup(groupId: number, profileId: number) {
    const group = await this.findGroup(groupId, profileId);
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

  async getDownloadUrl(fileId: number, profileId: number) {
    const file = await this.findFile(fileId, profileId);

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

  async removeGroupWithAssets(groupId: number, profileId: number) {
    const group = await this.removeGroup(groupId, profileId);

    await Promise.allSettled(
      group.files
        .filter((f) => f.cloudinaryPublicId)
        .map((f) => this.cloudinary.delete(f.cloudinaryPublicId!)),
    );

    return { success: true };
  }

  async removeFileWithAsset(
    groupId: number,
    fileId: number,
    profileId: number,
  ) {
    const group = await this.findGroup(groupId, profileId);
    if (!group.files.some((f) => f.id === fileId)) {
      throw new NotFoundException('File not found in this group');
    }

    const file = await this.removeFile(fileId, profileId);
    if (file.cloudinaryPublicId) {
      await this.cloudinary.delete(file.cloudinaryPublicId).catch(() => {});
    }

    return { success: true };
  }

  async findByProfile(profileId: number) {
    return this.database.query.instructorDocumentGroups.findMany({
      where: eq(schema.instructorDocumentGroups.profileId, profileId),
      with: { files: true },
      orderBy: schema.instructorDocumentGroups.createdAt,
    });
  }

  async createFile(profileId: number, input: CreateFileInput) {
    let group = await this.database.query.instructorDocumentGroups.findFirst({
      where: and(
        eq(schema.instructorDocumentGroups.profileId, profileId),
        eq(schema.instructorDocumentGroups.name, input.name),
      ),
    });

    if (!group) {
      [group] = await this.database
        .insert(schema.instructorDocumentGroups)
        .values({ profileId, name: input.name })
        .returning();
    }

    const [{ total }] = await this.database
      .select({ total: count() })
      .from(schema.instructorDocumentFiles)
      .where(eq(schema.instructorDocumentFiles.groupId, group.id));

    if (total >= 4) {
      throw new BadRequestException(
        'Maximum 4 files allowed per document group',
      );
    }

    const [file] = await this.database
      .insert(schema.instructorDocumentFiles)
      .values({
        groupId: group.id,
        url: input.url,
        cloudinaryPublicId: input.cloudinaryPublicId ?? null,
      })
      .returning();

    return { group, file };
  }

  async findGroup(groupId: number, profileId: number) {
    const group = await this.database.query.instructorDocumentGroups.findFirst({
      where: and(
        eq(schema.instructorDocumentGroups.id, groupId),
        eq(schema.instructorDocumentGroups.profileId, profileId),
      ),
      with: { files: true },
    });
    if (!group) throw new NotFoundException('Document group not found');
    return group;
  }

  async findFile(fileId: number, profileId: number) {
    const file = await this.database.query.instructorDocumentFiles.findFirst({
      where: eq(schema.instructorDocumentFiles.id, fileId),
      with: { group: true },
    });
    if (!file || file.group.profileId !== profileId) {
      throw new NotFoundException('Document file not found');
    }
    return file;
  }

  async removeGroup(groupId: number, profileId: number) {
    const group = await this.findGroup(groupId, profileId);
    await this.database
      .delete(schema.instructorDocumentGroups)
      .where(eq(schema.instructorDocumentGroups.id, groupId));
    return group;
  }

  async removeFile(fileId: number, profileId: number) {
    const file = await this.findFile(fileId, profileId);
    await this.database
      .delete(schema.instructorDocumentFiles)
      .where(eq(schema.instructorDocumentFiles.id, fileId));

    const [{ total }] = await this.database
      .select({ total: count() })
      .from(schema.instructorDocumentFiles)
      .where(eq(schema.instructorDocumentFiles.groupId, file.groupId));

    if (total === 0) {
      await this.database
        .delete(schema.instructorDocumentGroups)
        .where(eq(schema.instructorDocumentGroups.id, file.groupId));
    }

    return file;
  }
}
