import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { instructorOwnerRole, memberRole, statement } from '@config/auth';

const SCOPE_AWARE_RESOURCES = [
  'courses',
  'enrollments',
  'transactions',
  'reviews',
  'students',
  'categories',
  'announcements',
  'forums',
  'coupons',
  'refunds',
  'finance',
  'finance_daybook',
  'finance_ledger',
  'module_offers',
  'dashboard',
] as const;

@Injectable()
export class InstructorMeService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async getMe(userId?: string) {
    const profile = userId
      ? await this.database.query.instructorProfiles.findFirst({
          where: eq(schema.instructorProfiles.userId, userId),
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
    const role = hasFullAccess ? instructorOwnerRole : memberRole;

    return {
      id: user.id,
      name: user.name,
      slug: `instructor-${user.id}`,
      kind: 'instructor',
      resources: [],
      scopeAwareResources: SCOPE_AWARE_RESOURCES,
      scope: null,
      resourceActions: hasFullAccess ? statement : {},
      permissions: role.statements,
      createdAt: user.createdAt,
    };
  }
}
