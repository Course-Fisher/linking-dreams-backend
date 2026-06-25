import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';

interface CreateDocumentInput {
  name: string;
  url: string;
  type: string;
  cloudinaryPublicId?: string | null;
}

@Injectable()
export class InstructorDocumentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async findByProfile(profileId: number) {
    return this.database
      .select()
      .from(schema.instructorDocuments)
      .where(eq(schema.instructorDocuments.profileId, profileId))
      .orderBy(schema.instructorDocuments.createdAt);
  }

  async create(profileId: number, input: CreateDocumentInput) {
    const [doc] = await this.database
      .insert(schema.instructorDocuments)
      .values({
        profileId,
        name: input.name,
        url: input.url,
        type: input.type,
        cloudinaryPublicId: input.cloudinaryPublicId ?? null,
      })
      .returning();

    return doc;
  }

  async findOne(documentId: number, profileId: number) {
    const [doc] = await this.database
      .select()
      .from(schema.instructorDocuments)
      .where(
        and(
          eq(schema.instructorDocuments.id, documentId),
          eq(schema.instructorDocuments.profileId, profileId),
        ),
      )
      .limit(1);

    if (!doc) {
      throw new NotFoundException();
    }

    return doc;
  }

  async update(
    documentId: number,
    profileId: number,
    data: Record<string, any>,
  ) {
    const [updated] = await this.database
      .update(schema.instructorDocuments)
      .set(data)
      .where(
        and(
          eq(schema.instructorDocuments.id, documentId),
          eq(schema.instructorDocuments.profileId, profileId),
        ),
      )
      .returning();

    if (!updated) {
      throw new NotFoundException();
    }

    return updated;
  }

  async remove(documentId: number, profileId: number) {
    const [deleted] = await this.database
      .delete(schema.instructorDocuments)
      .where(
        and(
          eq(schema.instructorDocuments.id, documentId),
          eq(schema.instructorDocuments.profileId, profileId),
        ),
      )
      .returning();

    if (!deleted) {
      throw new NotFoundException();
    }

    return { success: true };
  }
}
