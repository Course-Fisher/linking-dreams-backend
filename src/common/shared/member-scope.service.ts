import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, inArray, isNotNull, or, SQL, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';

export interface RoleScope {
  role: string;
  categoryIds: number[] | null;
  instructorIds: string[] | null;
  courseIds: number[] | null;
}

export interface MemberScope {
  categoryIds: number[];
  instructorIds: string[];
  courseIds: number[];
}

const MATCHES_NOTHING = sql`false`;

@Injectable()
export class MemberScopeService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async scopesFor(session: UserSession): Promise<RoleScope[] | null> {
    return this.scopesForMember(
      session.session.activeOrganizationId,
      session.user.id,
    );
  }

  async scopesForMember(
    organizationId: string | null | undefined,
    userId: string | null | undefined,
  ): Promise<RoleScope[] | null> {
    if (!organizationId || !userId) return null;

    const member = await this.database.query.member.findFirst({
      where: and(
        eq(schema.member.organizationId, organizationId),
        eq(schema.member.userId, userId),
      ),
      columns: { role: true },
    });
    if (!member) return null;

    const roleNames = member.role
      .split(',')
      .map((role) => role.trim().toLowerCase())
      .filter((role) => role.length > 0);
    if (roleNames.length === 0) return null;

    const rows = await this.database
      .select({
        role: sql<string>`lower(${schema.roleScope.role})`,
        scopeType: schema.roleScope.scopeType,
        categoryId: schema.roleScope.categoryId,
        courseId: schema.roleScope.courseId,
        instructorId: schema.roleScope.instructorId,
      })
      .from(schema.roleScope)
      .where(
        and(
          eq(schema.roleScope.organizationId, organizationId),
          inArray(sql`lower(${schema.roleScope.role})`, roleNames),
        ),
      );

    if (rows.length === 0) return null;

    const scopedRoles = new Set(rows.map((row) => row.role));
    if (roleNames.some((role) => !scopedRoles.has(role))) return null;

    return roleNames.map((role) => {
      const all = rows.filter((row) => row.role === role);
      // Rows whose target was deleted are ignored, unless nothing valid is left.
      const valid = all.filter(hasTarget);
      const own = valid.length > 0 ? valid : all;
      return {
        role,
        categoryIds: dimension(own, 'category', (row) => row.categoryId),
        instructorIds: dimension(own, 'instructor', (row) => row.instructorId),
        courseIds: dimension(own, 'course', (row) => row.courseId),
      };
    });
  }

  async summaryFor(session: UserSession): Promise<MemberScope | null> {
    return this.summarise(await this.scopesFor(session));
  }

  async summaryForMember(
    organizationId: string | null | undefined,
    userId: string | null | undefined,
  ): Promise<MemberScope | null> {
    return this.summarise(await this.scopesForMember(organizationId, userId));
  }

  private summarise(scopes: RoleScope[] | null): MemberScope | null {
    if (!scopes) return null;

    return {
      categoryIds: unique(scopes.flatMap((scope) => scope.categoryIds ?? [])),
      instructorIds: unique(
        scopes.flatMap((scope) => scope.instructorIds ?? []),
      ),
      courseIds: unique(scopes.flatMap((scope) => scope.courseIds ?? [])),
    };
  }

  async courseCondition(session: UserSession): Promise<SQL | undefined> {
    const scopes = await this.scopesFor(session);
    if (!scopes) return undefined;

    const perRole = scopes.map((scope) => this.conditionForRole(scope));
    return perRole.length === 1 ? perRole[0] : or(...perRole);
  }

  async isCourseInMemberScope(
    organizationId: string,
    userId: string,
    courseId: number,
  ): Promise<boolean> {
    const scopes = await this.scopesForMember(organizationId, userId);
    if (!scopes) return true;

    const perRole = scopes.map((scope) => this.conditionForRole(scope));
    const condition = perRole.length === 1 ? perRole[0] : or(...perRole);
    const [match] = await this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(and(eq(schema.courses.id, courseId), condition))
      .limit(1);
    return !!match;
  }

  conditionForRole(scope: RoleScope): SQL {
    const clauses: SQL[] = [];

    if (scope.categoryIds !== null) {
      clauses.push(
        scope.categoryIds.length > 0
          ? inArray(
              schema.courses.categoryId,
              categoryWithChildren(scope.categoryIds),
            )
          : MATCHES_NOTHING,
      );
    }
    if (scope.instructorIds !== null) {
      clauses.push(
        scope.instructorIds.length > 0
          ? inArray(schema.courses.teacherId, scope.instructorIds)
          : MATCHES_NOTHING,
      );
    }
    if (scope.courseIds !== null) {
      clauses.push(
        scope.courseIds.length > 0
          ? inArray(schema.courses.id, scope.courseIds)
          : MATCHES_NOTHING,
      );
    }

    if (clauses.length === 0) return MATCHES_NOTHING;

    return clauses.length === 1 ? clauses[0] : and(...clauses)!;
  }

  courseIdsWhere(condition: SQL | undefined) {
    if (!condition) return undefined;
    return this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .where(condition);
  }

  studentIdsWhere(condition: SQL | undefined) {
    if (!condition) return undefined;
    return this.database
      .selectDistinct({ id: schema.enrollments.studentId })
      .from(schema.enrollments)
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(condition);
  }

  instructorIdsWhere(condition: SQL | undefined) {
    if (!condition) return undefined;
    return this.database
      .selectDistinct({ id: schema.courses.teacherId })
      .from(schema.courses)
      .where(condition);
  }

  courseIdPredicate(condition: SQL | undefined, column: SQL): SQL | undefined {
    if (!condition) return undefined;
    return sql`${column} IN (SELECT ${schema.courses.id} FROM ${schema.courses} WHERE ${condition})`;
  }

  instructorIdPredicate(
    condition: SQL | undefined,
    column: SQL,
  ): SQL | undefined {
    if (!condition) return undefined;
    return sql`${column} IN (SELECT DISTINCT ${schema.courses.teacherId} FROM ${schema.courses} WHERE ${condition})`;
  }

  transactionIdsWhere(condition: SQL | undefined) {
    if (!condition) return undefined;
    return this.database
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .innerJoin(
        schema.courses,
        eq(schema.transactions.courseId, schema.courses.id),
      )
      .where(condition);
  }

  categoryIdsWhere(condition: SQL | undefined) {
    if (!condition) return undefined;
    return this.database
      .selectDistinct({ id: schema.courses.categoryId })
      .from(schema.courses)
      .where(and(condition, isNotNull(schema.courses.categoryId)));
  }

  async resolveCourseId(
    kind: 'course' | 'section' | 'lesson',
    id: number,
  ): Promise<number | null> {
    if (kind === 'course') return id;

    if (kind === 'section') {
      const section = await this.database.query.sections.findFirst({
        where: eq(schema.sections.id, id),
        columns: { courseId: true },
      });
      return section?.courseId ?? null;
    }

    const lesson = await this.database.query.lessons.findFirst({
      where: eq(schema.lessons.id, id),
      columns: {},
      with: { section: { columns: { courseId: true } } },
    });
    return lesson?.section?.courseId ?? null;
  }

  async assertCoursesInScope(
    session: UserSession,
    courseIds: number[],
  ): Promise<void> {
    const wanted = unique(courseIds);
    if (wanted.length === 0) return;

    const condition = await this.courseCondition(session);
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

function hasTarget(row: {
  scopeType: string;
  categoryId: number | null;
  courseId: number | null;
  instructorId: string | null;
}) {
  if (row.scopeType === 'category') return row.categoryId !== null;
  if (row.scopeType === 'course') return row.courseId !== null;
  if (row.scopeType === 'instructor') return row.instructorId !== null;
  return false;
}

// Categories are at most one level deep, so a parent covers its direct children.
export function categoryWithChildren(ids: number[]) {
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  return sql`(SELECT scope_category.id FROM categories AS scope_category WHERE scope_category.id IN (${list}) OR scope_category.parent_id IN (${list}))`;
}

function dimension<Row extends { scopeType: string }, T>(
  rows: Row[],
  scopeType: string,
  pick: (row: Row) => T | null,
): T[] | null {
  const own = rows.filter((row) => row.scopeType === scopeType);
  if (own.length === 0) return null;
  return unique(own.map(pick));
}

function unique<T>(values: (T | null)[]): T[] {
  return [...new Set(values.filter((value): value is T => value !== null))];
}
