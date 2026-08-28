import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, asc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { DocumentFile, schema } from '@db/schema';
import {
  CloudinaryResourceType,
  CloudinaryService,
  resolveAssetFormat,
} from '@cloudinary/cloudinary.service';
import {
  isAcceptedDocument,
  MAX_DOCUMENT_SIZE_BYTES,
} from '@shared/upload-file-types';
import { findDocumentTypeSpec } from '../instructor-profiles/onboarding-fields';
import { CreateDocumentDto, DocumentType } from './dto/create-document.dto';

const SIGNED_URL_TTL_SECONDS = 3600;
const MAX_FILES_PER_GROUP = 4;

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

  private signGroup<G extends { files: DocumentFile[] }>(group: G) {
    return {
      ...group,
      files: group.files.map((file) => ({
        ...file,
        downloadUrl: file.cloudinaryPublicId
          ? this.cloudinary.signUrl(file.cloudinaryPublicId, {
              expiresIn: SIGNED_URL_TTL_SECONDS,
              resourceType: file.resourceType ?? undefined,
              format: resolveAssetFormat(file),
            })
          : file.url,
      })),
    };
  }

  findByProfile(profileId: number) {
    return this.database.query.instructorDocuments.findMany({
      where: eq(schema.instructorDocuments.profileId, profileId),
      orderBy: asc(schema.instructorDocuments.createdAt),
    });
  }

  private findGroupByProfileAndName(profileId: number, name: string) {
    return this.database.query.instructorDocuments.findFirst({
      where: and(
        eq(schema.instructorDocuments.profileId, profileId),
        eq(schema.instructorDocuments.name, name),
      ),
    });
  }

  private async findGroupById(groupId: number, profileId: number) {
    const group = await this.database.query.instructorDocuments.findFirst({
      where: and(
        eq(schema.instructorDocuments.id, groupId),
        eq(schema.instructorDocuments.profileId, profileId),
      ),
    });
    if (!group) throw new NotFoundException('Document not found');
    return group;
  }

  async findSignedGroups(profileId: number) {
    const groups = await this.findByProfile(profileId);
    return groups.map((group) => this.signGroup(group));
  }

  async findSignedGroup(groupId: number, profileId: number) {
    const group = await this.findGroupById(groupId, profileId);
    return this.signGroup(group);
  }

  async uploadDocument(
    profileId: number,
    dto: CreateDocumentDto,
    file?: Express.Multer.File,
  ) {
    let cloudinaryPublicId: string | undefined;
    let resourceType: CloudinaryResourceType | undefined;
    let url = '';

    if (file) {
      if (!isAcceptedDocument(file)) {
        throw new BadRequestException(
          'Unsupported file type, upload an image, PDF, Word, Excel, or CSV file',
        );
      }
      if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
        throw new BadRequestException(
          `Each file must be smaller than ${MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)}MB`,
        );
      }

      const result = await this.cloudinary.upload(
        file,
        'instructor-documents',
        { type: 'authenticated' },
      );
      cloudinaryPublicId = result.publicId;
      resourceType = result.resourceType;
      url = result.secureUrl;
    }

    return this.createFile(profileId, {
      name: dto.name,
      documentType: dto.documentType,
      metadata: dto.metadata,
      url,
      cloudinaryPublicId,
      resourceType,
      fileName: file?.originalname,
      mimeType: file?.mimetype,
      size: file?.size,
    });
  }

  async createFile(
    profileId: number,
    input: {
      name: string;
      url: string;
      cloudinaryPublicId?: string;
      documentType?: DocumentType;
      metadata?: Record<string, unknown>;
      resourceType?: CloudinaryResourceType;
      fileName?: string;
      mimeType?: string;
      size?: number;
    },
  ) {
    const newFile: DocumentFile | null = input.url
      ? {
          id: randomUUID(),
          url: input.url,
          cloudinaryPublicId: input.cloudinaryPublicId ?? null,
          resourceType: input.resourceType ?? null,
          name: input.fileName ?? null,
          mimeType: input.mimeType ?? null,
          size: input.size ?? null,
        }
      : null;

    const existing = await this.findGroupByProfileAndName(
      profileId,
      input.name,
    );

    if (!existing) {
      const [created] = await this.database
        .insert(schema.instructorDocuments)
        .values({
          profileId,
          name: input.name,
          documentType: input.documentType,
          metadata: input.metadata ?? {},
          files: newFile ? [newFile] : [],
        })
        .returning();
      return { group: created, file: newFile };
    }

    if (!newFile) {
      const [updated] = await this.database
        .update(schema.instructorDocuments)
        .set({
          metadata: input.metadata ?? existing.metadata,
          documentType: input.documentType ?? existing.documentType,
        })
        .where(eq(schema.instructorDocuments.id, existing.id))
        .returning();
      return { group: updated, file: null };
    }

    if (existing.files.length >= MAX_FILES_PER_GROUP) {
      throw new BadRequestException(
        `Maximum ${MAX_FILES_PER_GROUP} files allowed per document`,
      );
    }

    const [updated] = await this.database
      .update(schema.instructorDocuments)
      .set({ files: [...existing.files, newFile] })
      .where(eq(schema.instructorDocuments.id, existing.id))
      .returning();

    return { group: updated, file: newFile };
  }

  async updateGroup(
    groupId: number,
    profileId: number,
    dto: { name?: string; metadata?: Record<string, unknown> },
  ) {
    const existing = await this.findGroupById(groupId, profileId);

    const [updated] = await this.database
      .update(schema.instructorDocuments)
      .set({
        name: dto.name ?? existing.name,
        metadata: dto.metadata ?? existing.metadata,
      })
      .where(eq(schema.instructorDocuments.id, groupId))
      .returning();

    return this.signGroup(updated);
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
            resourceType: file.resourceType ?? undefined,
            format: resolveAssetFormat(file),
          }),
          expiresAt: Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SECONDS,
        };
      }
    }
    throw new NotFoundException('Document file not found');
  }

  async removeGroupWithAssets(groupId: number, profileId: number) {
    const group = await this.findGroupById(groupId, profileId);

    await this.database
      .delete(schema.instructorDocuments)
      .where(eq(schema.instructorDocuments.id, groupId));

    await Promise.allSettled(
      group.files
        .filter((f) => f.cloudinaryPublicId)
        .map((f) =>
          this.cloudinary.delete(f.cloudinaryPublicId!, {
            resourceType: f.resourceType ?? undefined,
            type: 'authenticated',
          }),
        ),
    );

    return { success: true };
  }

  async upsertIdentityDocument(
    profileId: number,
    dto: {
      idType: string;
      idNumber: string;
      metadata?: Record<string, string>;
      frontUrl: string;
      backUrl?: string;
    },
  ) {
    const fullMetadata: Record<string, string> = {
      idType: dto.idType,
      idNumber: dto.idNumber,
      ...(dto.metadata ?? {}),
    };

    const files: DocumentFile[] = [];
    if (dto.frontUrl) {
      files.push({
        id: randomUUID(),
        url: dto.frontUrl,
        cloudinaryPublicId: null,
        resourceType: null,
        name: 'Front',
        mimeType: null,
        size: null,
      });
    }
    if (dto.backUrl) {
      files.push({
        id: randomUUID(),
        url: dto.backUrl,
        cloudinaryPublicId: null,
        resourceType: null,
        name: 'Back',
        mimeType: null,
        size: null,
      });
    }

    const existing = await this.database.query.instructorDocuments.findFirst({
      where: and(
        eq(schema.instructorDocuments.profileId, profileId),
        eq(schema.instructorDocuments.documentType, 'personal'),
      ),
    });

    if (existing) {
      const [updated] = await this.database
        .update(schema.instructorDocuments)
        .set({
          metadata: fullMetadata,
          files,
        })
        .where(eq(schema.instructorDocuments.id, existing.id))
        .returning();
      return this.signGroup(updated);
    }

    const [created] = await this.database
      .insert(schema.instructorDocuments)
      .values({
        profileId,
        name: 'Government ID',
        documentType: 'personal',
        metadata: fullMetadata,
        files,
      })
      .returning();

    return this.signGroup(created);
  }

  async removeFileWithAsset(
    groupId: number,
    fileId: string,
    profileId: number,
  ) {
    const group = await this.findGroupById(groupId, profileId);
    const file = group.files.find((f) => f.id === fileId);
    if (!file) throw new NotFoundException('File not found in this document');

    const spec = findDocumentTypeSpec(group.documentType);
    const remaining = group.files.filter((f) => f.id !== fileId);
    if (remaining.length === 0 && !spec?.allowsFileless) {
      await this.database
        .delete(schema.instructorDocuments)
        .where(eq(schema.instructorDocuments.id, groupId));
    } else {
      await this.database
        .update(schema.instructorDocuments)
        .set({ files: remaining })
        .where(eq(schema.instructorDocuments.id, groupId));
    }

    if (file.cloudinaryPublicId) {
      await this.cloudinary
        .delete(file.cloudinaryPublicId, {
          resourceType: file.resourceType ?? undefined,
          type: 'authenticated',
        })
        .catch(() => {});
    }

    return { success: true };
  }
}
