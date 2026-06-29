import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';

interface CreateFileInput {
  name: string;
  url: string;
  cloudinaryPublicId?: string | null;
}

@Injectable()
export class InstructorDocumentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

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
