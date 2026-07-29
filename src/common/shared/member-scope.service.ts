import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, inArray, or, SQL } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

export interface MemberScope {
  categoryIds: number[];
  courseIds: number[];
  instructorIds: string[];
}

@Injectable()
export class MemberScopeService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async scopeFor(
    session: UserSession,
    resource: string,
  ): Promise<MemberScope | null> {
    const organizationId = session.session.activeOrganizationId;
    if (!organizationId) return null;

    const member = await this.database.query.member.findFirst({
      where: and(
        eq(schema.member.organizationId, organizationId),
        eq(schema.member.userId, session.user.id),
      ),
      columns: { role: true },
    });
    if (!member) return null;

    const roleNames = member.role
      .split(',')
      .map((role) => role.trim())
      .filter((role) => role.length > 0);
    if (roleNames.length === 0) return null;

    const rows = await this.database
      .select({
        role: schema.roleScope.role,
        categoryId: schema.roleScope.categoryId,
        courseId: schema.roleScope.courseId,
        instructorId: schema.roleScope.instructorId,
      })
      .from(schema.roleScope)
      .where(
        and(
          eq(schema.roleScope.organizationId, organizationId),
          eq(schema.roleScope.resource, resource),
          inArray(schema.roleScope.role, roleNames),
        ),
      );

    if (rows.length === 0) return null;

    const scopedRoles = new Set(rows.map((row) => row.role));
    if (roleNames.some((role) => !scopedRoles.has(role))) return null;

    return {
      categoryIds: unique(rows.map((row) => row.categoryId)),
      courseIds: unique(rows.map((row) => row.courseId)),
      instructorIds: unique(rows.map((row) => row.instructorId)),
    };
  }

  async courseCondition(
    session: UserSession,
    resource: string,
  ): Promise<SQL | undefined> {
    const scope = await this.scopeFor(session, resource);
    if (!scope) return undefined;

    const clauses: SQL[] = [];
    if (scope.categoryIds.length > 0) {
      clauses.push(inArray(schema.courses.categoryId, scope.categoryIds));
    }
    if (scope.courseIds.length > 0) {
      clauses.push(inArray(schema.courses.id, scope.courseIds));
    }
    if (scope.instructorIds.length > 0) {
      clauses.push(inArray(schema.courses.teacherId, scope.instructorIds));
    }

    if (clauses.length === 0) return undefined;

    return clauses.length === 1 ? clauses[0] : or(...clauses);
  }

  courseIdsWhere(condition: SQL | undefined) {
    if (!condition) return undefined;
    return this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(condition);
  }

  async assertCoursesInScope(
    session: UserSession,
    resource: string,
    courseIds: number[],
  ): Promise<void> {
    const wanted = unique(courseIds);
    if (wanted.length === 0) return;

    const condition = await this.courseCondition(session, resource);
    if (!condition) return;

    const matched = await this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(and(inArray(schema.courses.id, wanted), condition));

    if (matched.length !== wanted.length) {
      throw new ForbiddenException('errors.forbidden');
    }
  }
}

function unique<T>(values: (T | null)[]): T[] {
  return [...new Set(values.filter((value): value is T => value !== null))];
}
