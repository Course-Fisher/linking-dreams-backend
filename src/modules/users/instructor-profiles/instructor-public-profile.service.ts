import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { ACTIVE_ENROLLMENT_STATUSES } from '@modules/courses/courses.service';
import type { CourseType } from '@modules/courses/dto/create-course.dto';

type CourseRow = {
  id: number;
  slug: string;
  title: string;
  isFree: boolean;
  isFeatured: boolean;
  level: 'beginner' | 'intermediate' | 'advanced';
  type: CourseType;
  price: string | null;
  discountedPrice: string | null;
  thumbnail: string | null;
  teacherId: string;
  teacherName: string | null;
};

type ReviewStats = {
  courseId: number;
  avgRating: number | null;
  reviewsCount: number;
};

export interface IInstructorPublicProfile {
  headline: string | null;
  bio: string | null;
  rating: number | null;
  reviewsCount: number;
  studentsCount: number;
  coursesCount: number;
  courses: Array<{
    id: number;
    slug: string;
    title: string;
    isFree: boolean;
    isFeatured: boolean;
    level: 'beginner' | 'intermediate' | 'advanced';
    type: CourseType;
    price: string | null;
    discountedPrice: string | null;
    thumbnail: string | null;
    avgRating: number | null;
    teacher: { id: string; name: string | null };
  }>;
}

@Injectable()
export class InstructorPublicProfileService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  async getPublicProfile(teacherId: string): Promise<IInstructorPublicProfile> {
    const [instructorProfile, courseRows, studentRow] = await Promise.all([
      this.database.query.instructorProfiles.findFirst({
        where: eq(schema.instructorProfiles.userId, teacherId),
        columns: { headline: true, bio: true },
      }),
      this.database
        .select({
          id: schema.courses.id,
          slug: schema.courses.slug,
          title: schema.courses.title,
          isFree: schema.courses.isFree,
          isFeatured: schema.courses.isFeatured,
          level: schema.courses.level,
          type: schema.courses.type,
          price: schema.courses.price,
          discountedPrice: schema.courses.discountedPrice,
          thumbnail: schema.courses.thumbnail,
          teacherId: schema.courses.teacherId,
          teacherName: schema.user.name,
        })
        .from(schema.courses)
        .innerJoin(schema.user, eq(schema.courses.teacherId, schema.user.id))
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
    ]);

    const courseIds = courseRows.map((c) => c.id);

    const reviewStats: Map<number, ReviewStats> = new Map();
    let totalReviewsCount = 0;
    let weightedSum = 0;

    if (courseIds.length > 0) {
      const ratingRows = await this.database
        .select({
          courseId: schema.reviews.courseId,
          rating: schema.reviews.rating,
          count: count(),
        })
        .from(schema.reviews)
        .where(inArray(schema.reviews.courseId, courseIds))
        .groupBy(schema.reviews.courseId, schema.reviews.rating);

      const courseRatingBuckets = new Map<number, Map<number, number>>();
      for (const row of ratingRows) {
        if (!courseRatingBuckets.has(row.courseId)) {
          courseRatingBuckets.set(row.courseId, new Map());
        }
        courseRatingBuckets.get(row.courseId)!.set(row.rating, row.count);
      }

      for (const courseId of courseIds) {
        const buckets = courseRatingBuckets.get(courseId) ?? new Map();
        let courseReviewsCount = 0;
        let courseWeightedSum = 0;
        for (const [star, cnt] of buckets) {
          courseReviewsCount += cnt;
          courseWeightedSum += star * cnt;
        }
        const courseAvg =
          courseReviewsCount > 0
            ? courseWeightedSum / courseReviewsCount
            : null;
        reviewStats.set(courseId, {
          courseId,
          avgRating: courseAvg,
          reviewsCount: courseReviewsCount,
        });
        totalReviewsCount += courseReviewsCount;
        if (courseAvg !== null) {
          weightedSum += courseWeightedSum;
        }
      }
    }

    const overallRating =
      totalReviewsCount > 0 ? weightedSum / totalReviewsCount : null;

    const courses = courseRows.map((c: CourseRow) => {
      const stats = reviewStats.get(c.id);
      return {
        id: c.id,
        slug: c.slug,
        title: c.title,
        isFree: c.isFree,
        isFeatured: c.isFeatured,
        level: c.level,
        type: c.type,
        price: c.price,
        discountedPrice: c.discountedPrice,
        thumbnail: c.thumbnail,
        avgRating: stats?.avgRating ?? null,
        teacher: { id: c.teacherId, name: c.teacherName },
      };
    });

    return {
      headline: instructorProfile?.headline ?? null,
      bio: instructorProfile?.bio ?? null,
      rating: overallRating,
      reviewsCount: totalReviewsCount,
      studentsCount: Number(studentRow[0].count),
      coursesCount: courseRows.length,
      courses,
    };
  }
}
