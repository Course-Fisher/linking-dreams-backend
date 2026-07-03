import { Inject, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';
import { CreatePerformanceRecordDto } from './dto/create-performance-record.dto';

@Injectable()
export class PerformanceRecordsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly courseOwnershipService: CourseOwnershipService,
  ) {}

  async create(
    studentId: string,
    dto: CreatePerformanceRecordDto,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(
      dto.courseId,
      session,
    );

    const [record] = await this.database
      .insert(schema.performanceRecords)
      .values({
        studentId,
        courseId: dto.courseId,
        category: dto.category,
        title: dto.title,
        score: dto.score !== undefined ? String(dto.score) : undefined,
        maxScore: dto.maxScore !== undefined ? String(dto.maxScore) : undefined,
        metadata: dto.metadata ?? {},
        recordedById: session.user.id,
      })
      .returning();

    return record;
  }

  async listForStudent(
    studentId: string,
    courseId: number,
    session: UserSession,
  ) {
    await this.courseOwnershipService.assertCourseOwnership(courseId, session);

    return this.database.query.performanceRecords.findMany({
      where: and(
        eq(schema.performanceRecords.studentId, studentId),
        eq(schema.performanceRecords.courseId, courseId),
      ),
      orderBy: (records, { desc }) => [desc(records.recordedAt)],
    });
  }
}
