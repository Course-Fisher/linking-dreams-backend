import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  ACTIVE_ENROLLMENT_STATUSES,
  publicPriceFields,
  publicVisibilityCondition,
} from '@modules/courses/course-showcase';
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
  discountStartsAt: Date | null;
  discountEndsAt: Date | null;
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
  id: string;
  name: string;
  image: string | null;
  headline: string | null;
  bio: string | null;
  qualifications: string | null;
  highestQualification: string | null;
  academics: PublicAcademicEntry[];
  experience: PublicExperienceEntry[];
  previousCompanies: string[];
  teaching: PublicTeachingEntry[];
  certifications: string[];
  yearsOfExperience: number | null;
  currentOrganization: string | null;
  jobTitle: string | null;
  expertiseAreas: string | null;
  skills: string | null;
  location: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
  teachingLevels: string[];
  teachingLanguages: string[];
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
    effectivePrice: number;
    originalPrice: number;
    hasDiscount: boolean;
    thumbnail: string | null;
    avgRating: number | null;
    teacher: { id: string; name: string | null };
  }>;
}

const QUALIFICATION_RANK = [
  'see',
  'plus_two',
  'diploma',
  'bachelors',
  'masters',
  'mphil',
  'phd',
];

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

export interface PublicAcademicEntry {
  name: string;
  qualification: string | null;
  fieldOfStudy: string | null;
  institution: string | null;
  graduationYear: string | null;
}

export interface PublicExperienceEntry {
  title: string | null;
  company: string | null;
  startYear: string | null;
  endYear: string | null;
  description: string | null;
}

export interface PublicTeachingEntry {
  institution: string | null;
  position: string | null;
  duration: string | null;
  subjects: string | null;
  mode: string | null;
}

@Injectable()
export class InstructorPublicProfileService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  private async loadCredentials(
    profile: { id: number; verificationStatus: string } | undefined,
  ) {
    const empty = {
      highestQualification: null as string | null,
      academics: [] as PublicAcademicEntry[],
      experience: [] as PublicExperienceEntry[],
      previousCompanies: [] as string[],
      teaching: [] as PublicTeachingEntry[],
      certifications: [] as string[],
    };
    if (!profile || profile.verificationStatus !== 'approved') return empty;

    const documents = await this.database.query.instructorDocuments.findMany({
      where: and(
        eq(schema.instructorDocuments.profileId, profile.id),
        inArray(schema.instructorDocuments.documentType, [
          'academics',
          'experience',
          'teaching',
          'certificates',
        ]),
      ),
      columns: { documentType: true, name: true, metadata: true },
      orderBy: asc(schema.instructorDocuments.id),
    });

    const academics: PublicAcademicEntry[] = [];
    const experience: PublicExperienceEntry[] = [];
    const teaching: PublicTeachingEntry[] = [];
    const certifications: string[] = [];

    for (const doc of documents) {
      const meta = doc.metadata ?? {};
      if (doc.documentType === 'academics') {
        academics.push({
          name: doc.name,
          qualification: text(meta.qualification),
          fieldOfStudy: text(meta.fieldOfStudy),
          institution: text(meta.institution),
          graduationYear: text(meta.graduationYear),
        });
      } else if (doc.documentType === 'experience') {
        experience.push({
          title: text(meta.title),
          company: text(meta.company),
          startYear: text(meta.startYear),
          endYear: text(meta.endYear),
          description: text(meta.description),
        });
      } else if (doc.documentType === 'teaching') {
        teaching.push({
          institution: text(meta.institution),
          position: text(meta.position),
          duration: text(meta.duration),
          subjects: text(meta.subjects),
          mode: text(meta.mode),
        });
      } else {
        certifications.push(doc.name);
      }
    }

    const highestQualification =
      academics
        .map((a) => a.qualification)
        .filter((q): q is string => q !== null)
        .sort(
          (a, b) =>
            QUALIFICATION_RANK.indexOf(b) - QUALIFICATION_RANK.indexOf(a),
        )[0] ?? null;

    const previousCompanies = [
      ...new Set(
        experience.map((e) => e.company).filter((c): c is string => c !== null),
      ),
    ];

    return {
      highestQualification,
      academics,
      experience,
      previousCompanies,
      teaching,
      certifications,
    };
  }

  async hasInstructorProfile(userId: string): Promise<boolean> {
    const row = await this.database.query.instructorProfiles.findFirst({
      where: eq(schema.instructorProfiles.userId, userId),
      columns: { id: true },
    });
    return !!row;
  }

  async getPublicProfile(teacherId: string): Promise<IInstructorPublicProfile> {
    const [teacher, instructorProfile, courseRows, studentRow] =
      await Promise.all([
        this.database.query.user.findFirst({
          where: eq(schema.user.id, teacherId),
          columns: { id: true, name: true, image: true },
        }),
        this.database.query.instructorProfiles.findFirst({
          where: eq(schema.instructorProfiles.userId, teacherId),
          columns: {
            headline: true,
            bio: true,
            id: true,
            qualifications: true,
            verificationStatus: true,
            yearsOfExperience: true,
            currentOrganization: true,
            jobTitle: true,
            expertiseAreas: true,
            skills: true,
            location: true,
            linkedinUrl: true,
            websiteUrl: true,
            teachingLevels: true,
            teachingLanguages: true,
          },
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
            discountStartsAt: schema.courses.discountStartsAt,
            discountEndsAt: schema.courses.discountEndsAt,
            thumbnail: schema.courses.thumbnail,
            teacherId: schema.courses.teacherId,
            teacherName: schema.user.name,
          })
          .from(schema.courses)
          .innerJoin(schema.user, eq(schema.courses.teacherId, schema.user.id))
          .where(
            and(
              eq(schema.courses.teacherId, teacherId),
              publicVisibilityCondition(),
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

    const credentials = await this.loadCredentials(instructorProfile);
    if (!teacher) throw new NotFoundException('Instructor not found');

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
        ...publicPriceFields(c),
        thumbnail: c.thumbnail,
        avgRating: stats?.avgRating ?? null,
        teacher: { id: c.teacherId, name: c.teacherName },
      };
    });

    return {
      id: teacher.id,
      name: teacher.name,
      image: teacher.image,
      headline: instructorProfile?.headline ?? null,
      bio: instructorProfile?.bio ?? null,
      qualifications: instructorProfile?.qualifications ?? null,
      ...credentials,
      yearsOfExperience: instructorProfile?.yearsOfExperience ?? null,
      currentOrganization: instructorProfile?.currentOrganization ?? null,
      jobTitle: instructorProfile?.jobTitle ?? null,
      expertiseAreas: instructorProfile?.expertiseAreas ?? null,
      skills: instructorProfile?.skills ?? null,
      location: instructorProfile?.location ?? null,
      linkedinUrl: instructorProfile?.linkedinUrl ?? null,
      websiteUrl: instructorProfile?.websiteUrl ?? null,
      teachingLevels: instructorProfile?.teachingLevels ?? [],
      teachingLanguages: instructorProfile?.teachingLanguages ?? [],
      rating: overallRating,
      reviewsCount: totalReviewsCount,
      studentsCount: Number(studentRow[0].count),
      coursesCount: courseRows.length,
      courses,
    };
  }
}
