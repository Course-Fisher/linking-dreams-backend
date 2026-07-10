import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { ACTIVE_ENROLLMENT_STATUSES } from '@modules/courses/courses.service';

export interface IInstructorPublicProfile {
  bio: string | null;
  stats: {
    coursesCount: number;
    studentsCount: number;
    avgRating: number | null;
  };
}

@Injectable()
export class InstructorPublicProfileService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async getPublicProfile(teacherId: string): Promise<IInstructorPublicProfile> {
    const [instructorProfile, [courseRow], [studentRow], [ratingRow]] =
      await Promise.all([
        this.database.query.instructorProfiles.findFirst({
          where: eq(schema.instructorProfiles.userId, teacherId),
          columns: { bio: true },
        }),
        this.database
          .select({ count: count() })
          .from(schema.courses)
          .where(
            and(
              eq(schema.courses.teacherId, teacherId),
              eq(schema.courses.isPublished, true),
            ),
          ),
        this.database
          .select({
            count: sql<number>`COUNT(DISTINCT ${schema.enrollments.studentId})`,
          })
          .from(schema.enrollments)
          .innerJoin(
            schema.courses,
            eq(schema.enrollments.courseId, schema.courses.id),
          )
          .where(
            and(
              eq(schema.courses.teacherId, teacherId),
              inArray(schema.enrollments.status, ACTIVE_ENROLLMENT_STATUSES),
            ),
          ),
        this.database
          .select({
            avgRating: sql<string | null>`AVG(${schema.reviews.rating})`,
          })
          .from(schema.reviews)
          .innerJoin(
            schema.courses,
            eq(schema.reviews.courseId, schema.courses.id),
          )
          .where(eq(schema.courses.teacherId, teacherId)),
      ]);

    return {
      bio: instructorProfile?.bio ?? null,
      stats: {
        coursesCount: courseRow.count,
        studentsCount: Number(studentRow.count),
        avgRating: ratingRow.avgRating ? Number(ratingRow.avgRating) : null,
      },
    };
  }
}
