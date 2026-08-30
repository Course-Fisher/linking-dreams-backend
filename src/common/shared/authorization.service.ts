import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

function getActiveOrganizationKind(session: UserSession): unknown {
  return (session.session as Record<string, unknown>).activeOrganizationKind;
}

@Injectable()
export class AuthorizationService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  isAdmin(session: UserSession): boolean {
    return getActiveOrganizationKind(session) === 'platform';
  }

  async isInstructor(session: UserSession): Promise<boolean> {
    const profile = await this.database.query.instructorProfiles.findFirst({
      where: and(
        eq(schema.instructorProfiles.userId, session.user.id),
        eq(schema.instructorProfiles.verificationStatus, 'approved'),
      ),
      columns: { id: true },
    });
    return profile !== undefined;
  }
}
