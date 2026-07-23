import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { DocumentFile, schema } from '@db/schema';

type DocumentOwnerType =
  (typeof schema.documentOwnerTypeEnum.enumValues)[number];

export interface DocumentFileInput {
  url: string;
  name?: string | null;
  cloudinaryPublicId?: string | null;
}

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  private toDocumentFiles(files: DocumentFileInput[]): DocumentFile[] {
    return files.map((f) => ({
      id: randomUUID(),
      name: f.name ?? null,
      url: f.url,
      cloudinaryPublicId: f.cloudinaryPublicId ?? null,
    }));
  }

  findByOwner(ownerType: DocumentOwnerType, ownerId: number) {
    return this.database.query.documents.findFirst({
      where: and(
        eq(schema.documents.ownerType, ownerType),
        eq(schema.documents.ownerId, ownerId),
      ),
    });
  }

  findByOwners(ownerType: DocumentOwnerType, ownerIds: number[]) {
    return this.database.query.documents.findMany({
      where: and(
        eq(schema.documents.ownerType, ownerType),
        inArray(schema.documents.ownerId, ownerIds),
      ),
    });
  }

  findManyByOwner(ownerType: DocumentOwnerType, ownerId: number) {
    return this.database.query.documents.findMany({
      where: and(
        eq(schema.documents.ownerType, ownerType),
        eq(schema.documents.ownerId, ownerId),
      ),
      orderBy: asc(schema.documents.createdAt),
    });
  }

  findByOwnerAndName(
    ownerType: DocumentOwnerType,
    ownerId: number,
    name: string,
  ) {
    return this.database.query.documents.findFirst({
      where: and(
        eq(schema.documents.ownerType, ownerType),
        eq(schema.documents.ownerId, ownerId),
        eq(schema.documents.name, name),
      ),
    });
  }

  async upsertForOwner(
    ownerType: DocumentOwnerType,
    ownerId: number,
    data: {
      files?: DocumentFileInput[];
      name?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const existing = await this.findByOwner(ownerType, ownerId);
    const files =
      data.files !== undefined ? this.toDocumentFiles(data.files) : undefined;

    if (!existing) {
      const [created] = await this.database
        .insert(schema.documents)
        .values({
          ownerType,
          ownerId,
          name: data.name,
          files: files ?? [],
          metadata: data.metadata ?? {},
        })
        .returning();
      return created;
    }

    const [updated] = await this.database
      .update(schema.documents)
      .set({
        ...(files !== undefined && { files }),
        ...(data.name !== undefined && { name: data.name }),
        ...(data.metadata !== undefined && { metadata: data.metadata }),
      })
      .where(eq(schema.documents.id, existing.id))
      .returning();

    return updated;
  }

  async deleteForOwner(ownerType: DocumentOwnerType, ownerId: number) {
    await this.database
      .delete(schema.documents)
      .where(
        and(
          eq(schema.documents.ownerType, ownerType),
          eq(schema.documents.ownerId, ownerId),
        ),
      );
  }

  async appendFileToGroup(
    ownerType: DocumentOwnerType,
    ownerId: number,
    name: string,
    file: DocumentFileInput,
    maxFiles?: number,
  ) {
    let group = await this.findByOwnerAndName(ownerType, ownerId, name);
    if (!group) {
      [group] = await this.database
        .insert(schema.documents)
        .values({ ownerType, ownerId, name, files: [] })
        .returning();
    }

    if (maxFiles !== undefined && group.files.length >= maxFiles) {
      throw new Error(`Maximum ${maxFiles} files allowed per document group`);
    }

    const newFile = this.toDocumentFiles([file])[0];
    const [updated] = await this.database
      .update(schema.documents)
      .set({ files: [...group.files, newFile] })
      .where(eq(schema.documents.id, group.id))
      .returning();

    return { group: updated, file: newFile };
  }

  async findGroupById(
    id: number,
    ownerType: DocumentOwnerType,
    ownerId: number,
  ) {
    const group = await this.database.query.documents.findFirst({
      where: and(
        eq(schema.documents.id, id),
        eq(schema.documents.ownerType, ownerType),
        eq(schema.documents.ownerId, ownerId),
      ),
    });
    if (!group) throw new NotFoundException('Document group not found');
    return group;
  }

  async deleteGroupById(
    id: number,
    ownerType: DocumentOwnerType,
    ownerId: number,
  ) {
    const group = await this.findGroupById(id, ownerType, ownerId);
    await this.database
      .delete(schema.documents)
      .where(eq(schema.documents.id, id));
    return group;
  }

  async removeFileFromGroup(
    groupId: number,
    fileId: string,
    ownerType: DocumentOwnerType,
    ownerId: number,
  ) {
    const group = await this.findGroupById(groupId, ownerType, ownerId);
    const file = group.files.find((f) => f.id === fileId);
    if (!file) throw new NotFoundException('File not found in this group');

    const remaining = group.files.filter((f) => f.id !== fileId);
    if (remaining.length === 0) {
      await this.database
        .delete(schema.documents)
        .where(eq(schema.documents.id, groupId));
    } else {
      await this.database
        .update(schema.documents)
        .set({ files: remaining })
        .where(eq(schema.documents.id, groupId));
    }

    return file;
  }
}
