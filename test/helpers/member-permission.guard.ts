import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq } from 'drizzle-orm';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import type { TestDatabase } from './database';

interface PermissionCheck {
  permissions?: Record<string, string[]>;
}

/**
 * Stand-in for the better-auth guard: applies @MemberHasPermission using the
 * member's role permissions stored in organization_role.
 */
@Injectable()
export class TestMemberPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DATABASE_CONNECTION) private readonly db: TestDatabase,
  ) {}

  async canActivate(context: ExecutionContext) {
    const check = this.reflector.getAllAndOverride<PermissionCheck | undefined>(
      'MEMBER_HAS_PERMISSION',
      [context.getHandler(), context.getClass()],
    );
    if (!check?.permissions) return true;

    const { session } = context
      .switchToHttp()
      .getRequest<{ session?: UserSession }>();
    const organizationId = session?.session.activeOrganizationId;
    if (!organizationId) throw new ForbiddenException();

    const member = await this.db.query.member.findFirst({
      where: and(
        eq(schema.member.organizationId, organizationId),
        eq(schema.member.userId, session.user.id),
      ),
      columns: { role: true },
    });
    if (!member) throw new ForbiddenException();

    const roleNames = member.role.split(',').map((role) => role.trim());
    const roles = await this.db.query.organizationRole.findMany({
      where: eq(schema.organizationRole.organizationId, organizationId),
    });
    const granted = new Map<string, Set<string>>();
    for (const row of roles.filter((r) => roleNames.includes(r.role))) {
      const permission = JSON.parse(row.permission) as Record<string, string[]>;
      for (const [resource, actions] of Object.entries(permission)) {
        const set = granted.get(resource) ?? new Set<string>();
        for (const action of actions) set.add(action);
        granted.set(resource, set);
      }
    }
    if (roleNames.includes('owner')) return true;

    for (const [resource, actions] of Object.entries(check.permissions)) {
      if (!actions.every((action) => granted.get(resource)?.has(action))) {
        throw new ForbiddenException();
      }
    }
    return true;
  }
}
