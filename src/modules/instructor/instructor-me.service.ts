import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { instructorRole, memberRole } from '@config/auth';

export interface InstructorAccess {
  userId: string;
  name: string;
  hasFullAccess: boolean;
  permissions: Record<string, readonly string[]>;
  createdAt: Date;
}

@Injectable()
export class InstructorMeService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async getMe(userId?: string): Promise<InstructorAccess> {
    const profile = userId
      ? await this.database.query.instructorProfiles.findFirst({
          where: eq(schema.instructorProfiles.userId, userId),
          columns: { id: true },
        })
      : undefined;
    if (!profile) {
      throw new ForbiddenException('No instructor profile for this session');
    }

    const user = await this.database.query.user.findFirst({
      where: eq(schema.user.id, userId as string),
      columns: { id: true, name: true, role: true, createdAt: true },
    });
    if (!user) {
      throw new ForbiddenException('No instructor profile for this session');
    }

    const hasFullAccess = user.role === 'instructor';
    const role = hasFullAccess ? instructorRole : memberRole;

    return {
      userId: user.id,
      name: user.name,
      hasFullAccess,
      permissions: role.statements,
      createdAt: user.createdAt,
    };
  }
}
