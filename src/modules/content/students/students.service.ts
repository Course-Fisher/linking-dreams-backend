import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { SQL, and, desc, eq, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { cursorPage } from '../../../common/utils/pagination.util';
import { SearchQueryDto } from '../../../common/dto/pagination.dto';
import { AuthorizationService } from '../common/authorization.service';

const STUDENT_FIELDS = {
  id: schema.user.id,
  name: schema.user.name,
  email: schema.user.email,
  image: schema.user.image,
  createdAt: schema.user.createdAt,
} as const;

@Injectable()
export class StudentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async findAllForAdmin(params: SearchQueryDto) {
    const { search, cursor, limit = 10 } = params;

    const conditions: SQL[] = [eq(schema.user.role, 'student')];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        sql`(${schema.user.name} ILIKE ${pattern} OR ${schema.user.email} ILIKE ${pattern})`,
      );
    }
    if (cursor) {
      conditions.push(sql`${schema.user.createdAt} < ${cursor}`);
    }

    const rows = await this.database
      .select(STUDENT_FIELDS)
      .from(schema.user)
      .where(and(...conditions))
      .orderBy(desc(schema.user.createdAt))
      .limit(limit + 1);

    return cursorPage(rows, limit, 'createdAt');
  }

  async findAllForInstructor(session: UserSession, params: SearchQueryDto) {
    const { search, cursor, limit = 10 } = params;

    const conditions: SQL[] = [eq(schema.courses.teacherId, session.user.id)];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        sql`(${schema.user.name} ILIKE ${pattern} OR ${schema.user.email} ILIKE ${pattern})`,
      );
    }
    if (cursor) {
      conditions.push(sql`${schema.user.createdAt} < ${cursor}`);
    }

    const rows = await this.database
      .selectDistinct(STUDENT_FIELDS)
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(and(...conditions))
      .orderBy(desc(schema.user.createdAt))
      .limit(limit + 1);

    return cursorPage(rows, limit, 'createdAt');
  }

  async findByCourseForAdmin(
    courseId: number,
    params: { cursor?: string; limit?: number },
  ) {
    const { cursor, limit = 10 } = params;

    const conditions: SQL[] = [eq(schema.enrollments.courseId, courseId)];
    if (cursor) {
      conditions.push(sql`${schema.user.createdAt} < ${cursor}`);
    }

    const rows = await this.database
      .selectDistinct(STUDENT_FIELDS)
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(and(...conditions))
      .orderBy(desc(schema.user.createdAt))
      .limit(limit + 1);

    return cursorPage(rows, limit, 'createdAt');
  }

  async findByCourseForInstructor(
    courseId: number,
    session: UserSession,
    params: { cursor?: string; limit?: number },
  ) {
    const { cursor, limit = 10 } = params;

    const conditions: SQL[] = [
      eq(schema.courses.teacherId, session.user.id),
      eq(schema.enrollments.courseId, courseId),
    ];
    if (cursor) {
      conditions.push(sql`${schema.user.createdAt} < ${cursor}`);
    }

    const rows = await this.database
      .selectDistinct(STUDENT_FIELDS)
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(and(...conditions))
      .orderBy(desc(schema.user.createdAt))
      .limit(limit + 1);

    return cursorPage(rows, limit, 'createdAt');
  }
}
