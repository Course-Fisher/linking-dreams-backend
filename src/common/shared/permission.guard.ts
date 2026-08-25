import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService, UserSession } from '@thallesp/nestjs-better-auth';
import { fromNodeHeaders } from 'better-auth/node';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Request } from 'express';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { instructorOwnerRole, memberRole } from '@config/auth';
import {
  REQUIRE_PERMISSION_KEY,
  RequirePermissionMeta,
} from '@decorators/require-permission.decorator';

interface RequestWithSession extends Request {
  session: UserSession;
}

interface PermissionApi {
  hasPermission: (args: {
    headers: Headers;
    body: { permissions: Record<string, string[]> };
  }) => Promise<{ error: string | null; success: boolean }>;
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService<{ api: PermissionApi }>,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<
      RequirePermissionMeta | undefined
    >(REQUIRE_PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    if (!meta) return true;

    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const session = request.session;
    if (!session) return false;

    if (session.session.activeOrganizationId) {
      const { success } = await this.authService.api.hasPermission({
        headers: fromNodeHeaders(request.headers),
        body: { permissions: meta.permissions },
      });
      return success;
    }

    const profile = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, session.user.id),
      columns: { id: true },
    });
    if (!profile) return false;

    const role =
      session.user.role === 'instructor' ? instructorOwnerRole : memberRole;
    return Object.entries(meta.permissions).every(([resource, actions]) =>
      actions.every((action) =>
        (
          (role.statements as Record<string, readonly string[]>)[resource] ??
          []
        ).includes(action),
      ),
    );
  }
}
