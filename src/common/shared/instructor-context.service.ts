import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../database/database-connection';
import { schema } from '../database/schema';

@Injectable()
export class InstructorContextService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async tryResolveInstructorId(session: UserSession): Promise<string | null> {
    const activeOrganizationId = session.session.activeOrganizationId;
    if (!activeOrganizationId) return null;

    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.organizationId, activeOrganizationId),
      columns: { userId: true },
    });

    return profile?.userId ?? null;
  }

  async resolveInstructorId(session: UserSession): Promise<string> {
    const instructorId = await this.tryResolveInstructorId(session);
    if (!instructorId) {
      throw new ForbiddenException('No instructor organization in context');
    }
    return instructorId;
  }
}
