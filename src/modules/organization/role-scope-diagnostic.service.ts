import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  categoryWithChildren,
  MemberScopeService,
} from '@shared/member-scope.service';

type ScopeType = 'category' | 'instructor' | 'course';

export interface RoleScopeDiagnostic {
  role: string;
  permissions: Record<string, string[]>;
  isScoped: boolean;
  scopeRows: {
    scopeType: string;
    targetId: string | number | null;
    targetLabel: string | null;
    isOrphaned: boolean;
  }[];
  totals: {
    courses: number;
    inCategories: number | null;
    byInstructors: number | null;
    inCourseList: number | null;
    visibleToRole: number;
  };
  sampleVisibleCourses: { id: number; title: string }[];
  members: {
    userId: string;
    name: string;
    otherRoles: string[];
    hasExactRole: boolean;
  }[];
  findings: string[];
}

@Injectable()
export class RoleScopeDiagnosticService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly memberScope: MemberScopeService,
  ) {}

  async diagnose(
    session: { activeOrganizationId?: string },
    roleId: string,
  ): Promise<RoleScopeDiagnostic> {
    if (!session.activeOrganizationId) throw new ForbiddenException();
    const organizationId = session.activeOrganizationId;

    const roleRow = await this.database.query.organizationRole.findFirst({
      where: and(
        eq(schema.organizationRole.id, roleId),
        eq(schema.organizationRole.organizationId, organizationId),
      ),
    });
    if (!roleRow) throw new NotFoundException('Role not found');
    const role = roleRow.role;

    const rows = await this.database
      .select()
      .from(schema.roleScope)
      .where(eq(schema.roleScope.organizationId, organizationId));
    const own = rows.filter(
      (row) => row.role.toLowerCase() === role.toLowerCase(),
    );

    const scopeRows = await this.describeRows(own);
    const valid = own.filter((_, index) => !scopeRows[index].isOrphaned);
    const scope = this.toScope(role, valid.length > 0 ? valid : own);

    const [{ value: totalCourses }] = await this.database
      .select({ value: count() })
      .from(schema.courses);

    const byDimension = {
      inCategories: await this.countCategories(scope.categoryIds),
      byInstructors: await this.countWhere(
        scope.instructorIds,
        schema.courses.teacherId,
      ),
      inCourseList: await this.countWhere(scope.courseIds, schema.courses.id),
    };

    const isScoped = own.length > 0;
    const condition = isScoped
      ? this.memberScope.conditionForRole(scope)
      : undefined;
    const visible = await this.database
      .select({ id: schema.courses.id, title: schema.courses.title })
      .from(schema.courses)
      .where(condition)
      .limit(20);
    const [{ value: visibleCount }] = await this.database
      .select({ value: count() })
      .from(schema.courses)
      .where(condition);

    const members = await this.membersWithRole(organizationId, role);
    const findings = this.findings({
      isScoped,
      scopeRows,
      scope,
      byDimension,
      visibleCount,
      totalCourses,
      members,
    });

    return {
      role,
      permissions: JSON.parse(roleRow.permission) as Record<string, string[]>,
      isScoped,
      scopeRows,
      totals: {
        courses: totalCourses,
        ...byDimension,
        visibleToRole: visibleCount,
      },
      sampleVisibleCourses: visible,
      members,
      findings,
    };
  }

  private toScope(
    role: string,
    rows: (typeof schema.roleScope.$inferSelect)[],
  ) {
    const pick = <T>(
      type: ScopeType,
      value: (r: (typeof rows)[number]) => T | null,
    ) => {
      const own = rows.filter((row) => row.scopeType === type);
      if (own.length === 0) return null;
      return [...new Set(own.map(value).filter((v): v is T => v !== null))];
    };
    return {
      role,
      categoryIds: pick('category', (r) => r.categoryId),
      instructorIds: pick('instructor', (r) => r.instructorId),
      courseIds: pick('course', (r) => r.courseId),
    };
  }

  private async countCategories(ids: number[] | null) {
    if (ids === null) return null;
    if (ids.length === 0) return 0;
    const [{ value }] = await this.database
      .select({ value: count() })
      .from(schema.courses)
      .where(inArray(schema.courses.categoryId, categoryWithChildren(ids)));
    return value;
  }

  private async countWhere(
    ids: (number | string)[] | null,
    column:
      | typeof schema.courses.categoryId
      | typeof schema.courses.teacherId
      | typeof schema.courses.id,
  ): Promise<number | null> {
    if (ids === null) return null;
    if (ids.length === 0) return 0;
    const [{ value }] = await this.database
      .select({ value: count() })
      .from(schema.courses)
      .where(inArray(column, ids as never));
    return value;
  }

  private async describeRows(rows: (typeof schema.roleScope.$inferSelect)[]) {
    return Promise.all(
      rows.map(async (row) => {
        if (row.scopeType === 'category') {
          const target =
            row.categoryId === null
              ? undefined
              : await this.database.query.categories.findFirst({
                  where: eq(schema.categories.id, row.categoryId),
                  columns: { title: true },
                });
          return {
            scopeType: row.scopeType,
            targetId: row.categoryId,
            targetLabel: target?.title ?? null,
            isOrphaned: !target,
          };
        }
        if (row.scopeType === 'instructor') {
          const target =
            row.instructorId === null
              ? undefined
              : await this.database.query.user.findFirst({
                  where: eq(schema.user.id, row.instructorId),
                  columns: { name: true },
                });
          return {
            scopeType: row.scopeType,
            targetId: row.instructorId,
            targetLabel: target?.name ?? null,
            isOrphaned: !target,
          };
        }
        const target =
          row.courseId === null
            ? undefined
            : await this.database.query.courses.findFirst({
                where: eq(schema.courses.id, row.courseId),
                columns: { title: true },
              });
        return {
          scopeType: row.scopeType,
          targetId: row.courseId,
          targetLabel: target?.title ?? null,
          isOrphaned: !target,
        };
      }),
    );
  }

  private async membersWithRole(organizationId: string, role: string) {
    const members = await this.database
      .select({
        userId: schema.member.userId,
        name: schema.user.name,
        roles: schema.member.role,
      })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
      .where(eq(schema.member.organizationId, organizationId));

    return members
      .map((member) => ({
        userId: member.userId,
        name: member.name,
        names: member.roles.split(',').map((name) => name.trim()),
      }))
      .filter((member) =>
        member.names.some((name) => name.toLowerCase() === role.toLowerCase()),
      )
      .map((member) => ({
        userId: member.userId,
        name: member.name,
        otherRoles: member.names.filter(
          (name) => name.toLowerCase() !== role.toLowerCase(),
        ),
        hasExactRole: member.names.includes(role),
      }));
  }

  private findings(input: {
    isScoped: boolean;
    scopeRows: RoleScopeDiagnostic['scopeRows'];
    scope: {
      categoryIds: number[] | null;
      instructorIds: string[] | null;
      courseIds: number[] | null;
    };
    byDimension: {
      inCategories: number | null;
      byInstructors: number | null;
      inCourseList: number | null;
    };
    visibleCount: number;
    totalCourses: number;
    members: RoleScopeDiagnostic['members'];
  }): string[] {
    const out: string[] = [];

    if (input.totalCourses === 0)
      out.push('There are no courses in the platform yet.');

    if (!input.isScoped) {
      out.push(
        'This role has no scope rows, so it is unrestricted and sees every course. An empty list for it is not caused by scope.',
      );
    }

    for (const row of input.scopeRows.filter((r) => r.isOrphaned)) {
      out.push(
        `A ${row.scopeType} scope row points to something that no longer exists, so it is ignored. Edit the role and save it to remove it.`,
      );
    }

    if (input.isScoped) {
      const { inCategories, byInstructors, inCourseList } = input.byDimension;
      if (inCategories === 0) {
        out.push(
          'No course belongs to the selected categories or their subcategories.',
        );
      }
      if (byInstructors === 0) {
        out.push('The selected instructors have no courses.');
      }
      if (inCourseList === 0) {
        out.push('None of the selected courses exist.');
      }
      if (
        input.visibleCount === 0 &&
        (inCategories ?? 1) > 0 &&
        (byInstructors ?? 1) > 0 &&
        (inCourseList ?? 1) > 0
      ) {
        out.push(
          'Each selection matches courses on its own, but no course matches all of them together (a course must be in the category and taught by one of the instructors). Widen the selection or remove one level.',
        );
      }
      if (input.visibleCount > 0) {
        out.push(
          `This role can see ${input.visibleCount} of ${input.totalCourses} courses.`,
        );
      }
    }

    if (input.members.length === 0) {
      out.push('No member currently holds this role.');
    }
    for (const member of input.members.filter((m) => !m.hasExactRole)) {
      out.push(
        `${member.name} has this role saved with different capitals, so its permissions do not apply to them. Assign the role to them again.`,
      );
    }
    for (const member of input.members.filter((m) => m.otherRoles.length > 0)) {
      out.push(
        `${member.name} also holds ${member.otherRoles.join(', ')}. If any of those roles has no scope, ${member.name} is unrestricted; if they are scoped too, their courses are combined.`,
      );
    }

    return out;
  }
}
