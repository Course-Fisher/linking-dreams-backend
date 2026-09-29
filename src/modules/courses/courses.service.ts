import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  ne,
  notInArray,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';

import { EventEmitter2 } from '@nestjs/event-emitter';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { paginate } from '@utils/pagination.util';
import {
  PENDING_VERIFICATION,
  hasPendingVerification,
} from '@modules/commerce/enrollments/enrollment-state';
import { InstructorPublicProfileService } from '../users/instructor-profiles/instructor-public-profile.service';
import { ResourcesService } from './resources/resources.service';
import { CreateCourseDto, type CourseType } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import {
  assertCoursePricingUnlocked,
  normalizeCoursePricing,
  normalizeDiscountWindow,
} from './pricing-rules';
import {
  DEFAULT_BUNDLE_TITLE,
  DEFAULT_SECTION_TITLE,
  planCourseScaffold,
  resolveEffectivePrice,
} from './course-scaffold';

interface CoursesQueryParams {
  scopeCondition?: SQL;
  search?: string;
  isPublished?: boolean;
  status?: 'draft' | 'pending' | 'reviewed' | 'rejected';
  page?: number;
  limit?: number;
  categoryId?: number;
  teacherId?: string;
  isFeatured?: boolean;
  level?: 'beginner' | 'intermediate' | 'advanced';
  type?: CourseType;
  sortBy?: 'newest' | 'popular' | 'trending';
  sortField?: 'title' | 'price' | 'createdAt' | 'status';
  sortOrder?: 'asc' | 'desc';
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
}

const STAFF_COURSE_SORT_COLUMNS = {
  title: schema.courses.title,
  price: schema.courses.price,
  createdAt: schema.courses.createdAt,
  status: schema.courses.status,
} as const;

export const ACTIVE_ENROLLMENT_STATUSES = ['active', 'completed'] as const;

export const PUBLIC_COURSE_CARD_COLUMNS = {
  id: true,
  slug: true,
  title: true,
  description: true,
  isFree: true,
  level: true,
  type: true,
  price: true,
  isFeatured: true,
  enrollmentOpen: true,
  thumbnail: true,
  discountedPrice: true,
  promotionalVideo: true,
  startTime: true,
  endTime: true,
  startHour: true,
  endHour: true,
  durationValue: true,
  durationUnit: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const PUBLIC_COURSE_CARD_RELATIONS = {
  category: {
    columns: { id: true, slug: true, title: true, description: true },
  },
  teacher: { columns: { id: true, name: true, image: true } },
} as const;

const STAFF_COURSE_COLUMNS = {
  ...PUBLIC_COURSE_CARD_COLUMNS,
  subtitle: true,
  whatYouWillLearn: true,
  requirements: true,
  isPublished: true,
  status: true,
  splitPercentage: true,
  teacherId: true,
  categoryId: true,
  updatedAt: true,
  language: true,
  captions: true,
  discountStartsAt: true,
  discountEndsAt: true,
  hasCertificate: true,
} as const;

const STAFF_COURSE_RELATIONS = {
  category: {
    columns: { id: true, slug: true, title: true, description: true },
  },
  teacher: { columns: { id: true, name: true, email: true } },
} as const;

@Injectable()
export class CoursesService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly eventEmitter: EventEmitter2,
    private readonly instructorContext: InstructorContextService,
    private readonly memberScope: MemberScopeService,
    private readonly instructorPublicProfile: InstructorPublicProfileService,
    private readonly resourcesService: ResourcesService,
    private readonly studentAccess: StudentCourseAccessService,
  ) {}

  private async assertCourseInScope(
    session: UserSession,
    courseId: number,
  ): Promise<void> {
    try {
      await this.memberScope.assertCoursesInScope(session, [courseId]);
    } catch {
      throw new NotFoundException();
    }
  }

  async create(createCourseDto: CreateCourseDto, session: UserSession) {
    const slug = slugify(createCourseDto.title, { lower: true });

    const existingCourse = await this.database.query.courses.findFirst({
      where: eq(schema.courses.slug, slug),
      columns: { id: true },
    });
    if (existingCourse) {
      throw new ConflictException('A course with this title already exists');
    }

    const pricing = normalizeCoursePricing(
      createCourseDto.isFree,
      createCourseDto.price,
      createCourseDto.discountedPrice,
    );

    const {
      discountStartsAt,
      discountEndsAt,
      startTime,
      endTime,
      startHour,
      endHour,
      moduleCount,
      ...createRest
    } = createCourseDto;

    const { schedule, modules } = planCourseScaffold(
      { startTime, endTime, startHour, endHour },
      { moduleCount },
    );

    const discountWindow = normalizeDiscountWindow(
      pricing.discountedPrice,
      discountStartsAt,
      discountEndsAt,
    );

    const teacherId = this.instructorContext.resolveInstructorId(session);
    const isAdminCreated = this.authorizationService.isAdmin(session);
    const bundlePrice = resolveEffectivePrice(
      pricing.price,
      pricing.discountedPrice,
    );

    return this.database.transaction(async (tx) => {
      const [newCourse] = await tx
        .insert(schema.courses)
        .values({
          ...createRest,
          slug,
          teacherId,
          isFree: pricing.isFree,
          price: pricing.price.toString(),
          discountedPrice: pricing.discountedPrice.toString(),
          discountStartsAt: discountWindow.discountStartsAt,
          discountEndsAt: discountWindow.discountEndsAt,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          startHour: schedule.startHour,
          endHour: schedule.endHour,
          isPublished: false,
          status: 'draft',
        })
        .returning();

      await tx.insert(schema.sections).values({
        courseId: newCourse.id,
        slug: slugify(DEFAULT_SECTION_TITLE, { lower: true }),
        title: DEFAULT_SECTION_TITLE,
        order: 1,
        isFree: pricing.isFree,
        isPublished: false,
        createdBy: session.user.id,
        isAdminCreated,
      });

      const [bundle] = await tx
        .insert(schema.moduleBundles)
        .values({
          courseId: newCourse.id,
          title: DEFAULT_BUNDLE_TITLE,
          price: bundlePrice.toFixed(2),
          order: 0,
        })
        .returning({ id: schema.moduleBundles.id });

      await tx.insert(schema.courseModules).values(
        modules.map((plannedModule) => ({
          courseId: newCourse.id,
          bundleId: bundle.id,
          title: plannedModule.title,
          description: plannedModule.description,
          order: plannedModule.order,
          type: 'regular' as const,
          status: 'draft' as const,
          isPublished: false,
          liveStartedAt: plannedModule.liveStartedAt,
          liveEndedAt: plannedModule.liveEndedAt,
          createdBy: session.user.id,
          isAdminCreated,
        })),
      );

      return newCourse;
    });
  }

  private buildCourseFilterConditions(params: {
    scopeCondition?: SQL;
    categoryId?: number;
    teacherId?: string;
    isFeatured?: boolean;
    level?: 'beginner' | 'intermediate' | 'advanced';
    type?: CourseType;
    isPublished?: boolean;
    status?: 'draft' | 'pending' | 'reviewed' | 'rejected';
    search?: string;
  }): SQL[] {
    const conditions: SQL[] = [];

    if (params.scopeCondition) conditions.push(params.scopeCondition);
    if (params.categoryId !== undefined)
      conditions.push(eq(schema.courses.categoryId, params.categoryId));
    if (params.teacherId !== undefined)
      conditions.push(eq(schema.courses.teacherId, params.teacherId));
    if (params.isFeatured !== undefined)
      conditions.push(eq(schema.courses.isFeatured, params.isFeatured));
    if (params.level) conditions.push(eq(schema.courses.level, params.level));
    if (params.type) conditions.push(eq(schema.courses.type, params.type));
    if (params.isPublished !== undefined)
      conditions.push(eq(schema.courses.isPublished, params.isPublished));
    if (params.status)
      conditions.push(eq(schema.courses.status, params.status));
    if (params.search)
      conditions.push(
        sql`${schema.courses.title} ILIKE ${'%' + params.search + '%'}`,
      );

    return conditions;
  }

  async findAll(params: CoursesQueryParams) {
    const {
      search,
      page = 1,
      limit = 10,
      categoryId,
      teacherId,
      isFeatured,
      level,
      type,
      sortBy = 'newest',
      minPrice,
      maxPrice,
      minRating,
    } = params;

    const offset = (page - 1) * limit;

    const enrollmentAgg = this.database
      .select({
        courseId: schema.enrollments.courseId,
        total: sql<number>`COUNT(*)`.as('total'),
        recent:
          sql<number>`COUNT(*) FILTER (WHERE ${schema.enrollments.enrolledAt} >= NOW() - INTERVAL '30 days')`.as(
            'recent',
          ),
      })
      .from(schema.enrollments)
      .where(
        and(
          inArray(schema.enrollments.status, ACTIVE_ENROLLMENT_STATUSES),
          ne(schema.enrollments.accessType, 'free'),
        ),
      )
      .groupBy(schema.enrollments.courseId)
      .as('enrollment_agg');

    const ratingAgg = this.database
      .select({
        courseId: schema.reviews.courseId,
        avgRating: sql<string>`AVG(${schema.reviews.rating})`.as('avg_rating'),
      })
      .from(schema.reviews)
      .groupBy(schema.reviews.courseId)
      .as('rating_agg');

    const conditions: SQL[] = [
      eq(schema.courses.isPublished, true),
      ...this.buildCourseFilterConditions({
        categoryId,
        teacherId,
        isFeatured,
        level,
        type,
        search,
      }),
    ];
    if (minPrice !== undefined)
      conditions.push(
        sql`COALESCE(${schema.courses.discountedPrice}, ${schema.courses.price}, 0)::numeric >= ${minPrice}`,
      );
    if (maxPrice !== undefined)
      conditions.push(
        sql`COALESCE(${schema.courses.discountedPrice}, ${schema.courses.price}, 0)::numeric <= ${maxPrice}`,
      );
    if (minRating !== undefined)
      conditions.push(
        sql`COALESCE(${ratingAgg.avgRating}, 0)::numeric >= ${minRating}`,
      );

    const orderColumn =
      sortBy === 'popular'
        ? desc(sql`COALESCE(${enrollmentAgg.total}, 0)`)
        : sortBy === 'trending'
          ? desc(sql`COALESCE(${enrollmentAgg.recent}, 0)`)
          : desc(schema.courses.createdAt);

    const [{ total }] = await this.database
      .select({ total: count() })
      .from(schema.courses)
      .leftJoin(enrollmentAgg, eq(schema.courses.id, enrollmentAgg.courseId))
      .leftJoin(ratingAgg, eq(schema.courses.id, ratingAgg.courseId))
      .where(and(...conditions));

    const idRows = await this.database
      .select({
        id: schema.courses.id,
        avgRating: sql<string | null>`${ratingAgg.avgRating}`,
      })
      .from(schema.courses)
      .leftJoin(enrollmentAgg, eq(schema.courses.id, enrollmentAgg.courseId))
      .leftJoin(ratingAgg, eq(schema.courses.id, ratingAgg.courseId))
      .where(and(...conditions))
      .orderBy(orderColumn)
      .limit(limit + 1)
      .offset(offset);

    if (idRows.length === 0) return { ...paginate([], limit, page), total };

    const orderedIds = idRows.map((r) => r.id);
    const ratingById = new Map(idRows.map((r) => [r.id, r.avgRating]));

    const courses = await this.database.query.courses.findMany({
      where: inArray(schema.courses.id, orderedIds),
      columns: PUBLIC_COURSE_CARD_COLUMNS,
      with: PUBLIC_COURSE_CARD_RELATIONS,
    });
    const courseById = new Map(courses.map((c) => [c.id, c]));

    const sectionCounts = await this.database
      .select({
        courseId: schema.sections.courseId,
        count: count(schema.sections.id),
      })
      .from(schema.sections)
      .where(inArray(schema.sections.courseId, orderedIds))
      .groupBy(schema.sections.courseId);
    const studentCountMap = new Map(
      sectionCounts.map((c) => [c.courseId, c.count]),
    );

    const ordered = orderedIds
      .map((id) => courseById.get(id))
      .filter((c): c is NonNullable<typeof c> => c !== undefined)
      .map((c) => {
        const rating = ratingById.get(c.id);
        return {
          ...c,
          sectionsCount: studentCountMap.get(c.id) ?? 0,
          avgRating: rating ? Number(rating) : null,
        };
      });

    return { ...paginate(ordered, limit, page), total };
  }

  async findRecommended(session: UserSession | null, limit = 10) {
    const studentId = session?.user?.id;

    const [prefCategories, enrolledCategories, myEnrollments] = studentId
      ? await Promise.all([
          this.database
            .select({
              categoryId: schema.studentCategoryPreferences.categoryId,
            })
            .from(schema.studentCategoryPreferences)
            .where(eq(schema.studentCategoryPreferences.studentId, studentId)),
          this.database
            .selectDistinct({ categoryId: schema.courses.categoryId })
            .from(schema.enrollments)
            .innerJoin(
              schema.courses,
              eq(schema.enrollments.courseId, schema.courses.id),
            )
            .where(eq(schema.enrollments.studentId, studentId)),
          this.database
            .select({ courseId: schema.enrollments.courseId })
            .from(schema.enrollments)
            .where(eq(schema.enrollments.studentId, studentId)),
        ])
      : [[], [], []];

    const categoryIds = [
      ...new Set(
        [...prefCategories, ...enrolledCategories]
          .map((c) => c.categoryId)
          .filter((id): id is number => id !== null),
      ),
    ];
    const enrolledCourseIds = myEnrollments.map((e) => e.courseId);

    const baseConditions: SQL[] = [eq(schema.courses.isPublished, true)];
    if (enrolledCourseIds.length > 0)
      baseConditions.push(notInArray(schema.courses.id, enrolledCourseIds));

    if (categoryIds.length > 0) {
      const courses = await this.database.query.courses.findMany({
        where: and(
          ...baseConditions,
          inArray(schema.courses.categoryId, categoryIds),
        ),
        limit,
        orderBy: desc(schema.courses.createdAt),
        columns: PUBLIC_COURSE_CARD_COLUMNS,
        with: PUBLIC_COURSE_CARD_RELATIONS,
      });
      if (courses.length > 0) return this.enrichCourseCards(courses);
    }

    const fallback = await this.database.query.courses.findMany({
      where: and(...baseConditions),
      limit,
      orderBy: [
        desc(schema.courses.isFeatured),
        desc(schema.courses.createdAt),
      ],
      columns: PUBLIC_COURSE_CARD_COLUMNS,
      with: PUBLIC_COURSE_CARD_RELATIONS,
    });
    return this.enrichCourseCards(fallback);
  }

  private async enrichCourseCards<T extends { id: number }>(courses: T[]) {
    if (courses.length === 0) return [];
    const ids = courses.map((c) => c.id);

    const [sectionCounts, ratings] = await Promise.all([
      this.database
        .select({
          courseId: schema.sections.courseId,
          count: count(schema.sections.id),
        })
        .from(schema.sections)
        .where(inArray(schema.sections.courseId, ids))
        .groupBy(schema.sections.courseId),
      this.database
        .select({
          courseId: schema.reviews.courseId,
          avgRating: sql<string>`AVG(${schema.reviews.rating})`.as(
            'avg_rating',
          ),
        })
        .from(schema.reviews)
        .where(inArray(schema.reviews.courseId, ids))
        .groupBy(schema.reviews.courseId),
    ]);

    const sectionMap = new Map(sectionCounts.map((s) => [s.courseId, s.count]));
    const ratingMap = new Map(ratings.map((r) => [r.courseId, r.avgRating]));

    return courses.map((c) => {
      const rating = ratingMap.get(c.id);
      return {
        ...c,
        sectionsCount: sectionMap.get(c.id) ?? 0,
        avgRating: rating ? Number(rating) : null,
      };
    });
  }

  async findAllForInstructor(session: UserSession, params: CoursesQueryParams) {
    const {
      search,
      isPublished,
      status,
      page = 1,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      type,
      sortBy = 'newest',
      sortField,
      sortOrder,
    } = params;

    const offset = (page - 1) * limit;

    const instructorId = this.instructorContext.resolveInstructorId(session);

    const conditions: SQL[] = [
      eq(schema.courses.teacherId, instructorId),
      ...this.buildCourseFilterConditions({
        categoryId,
        isFeatured,
        level,
        type,
        isPublished,
        status,
        search,
      }),
    ];

    const orderBy = this.resolveStaffOrderBy({ sortField, sortOrder, sortBy });

    const courses = await this.database.query.courses.findMany({
      where: and(...conditions),
      limit: limit + 1,
      offset,
      orderBy,
      columns: STAFF_COURSE_COLUMNS,
      with: STAFF_COURSE_RELATIONS,
    });

    const instructorCourseIds = courses.map((c) => c.id);
    let instructorCountMap = new Map<number, number>();
    if (instructorCourseIds.length > 0) {
      const sectionCounts = await this.database
        .select({
          courseId: schema.sections.courseId,
          count: count(schema.sections.id),
        })
        .from(schema.sections)
        .where(inArray(schema.sections.courseId, instructorCourseIds))
        .groupBy(schema.sections.courseId);
      instructorCountMap = new Map(
        sectionCounts.map((c) => [c.courseId, c.count]),
      );
    }

    return paginate(
      courses.map((c) => ({
        ...c,
        sectionsCount: instructorCountMap.get(c.id) ?? 0,
      })),
      limit,
      page,
    );
  }

  async findAllForAdmin(params: CoursesQueryParams) {
    const {
      scopeCondition,
      search,
      isPublished,
      status,
      page = 1,
      limit = 10,
      categoryId,
      isFeatured,
      level,
      type,
      sortBy = 'newest',
      sortField,
      sortOrder,
    } = params;

    const offset = (page - 1) * limit;

    const conditions = this.buildCourseFilterConditions({
      scopeCondition,
      categoryId,
      isFeatured,
      level,
      type,
      isPublished,
      status,
      search,
    });

    const orderBy = this.resolveStaffOrderBy({ sortField, sortOrder, sortBy });
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const courses = await this.database.query.courses.findMany({
      where,
      limit: limit + 1,
      offset,
      orderBy,
      columns: STAFF_COURSE_COLUMNS,
      with: STAFF_COURSE_RELATIONS,
    });

    const adminCourseIds = courses.map((c) => c.id);
    let adminCountMap = new Map<number, number>();
    if (adminCourseIds.length > 0) {
      const sectionCounts = await this.database
        .select({
          courseId: schema.sections.courseId,
          count: count(schema.sections.id),
        })
        .from(schema.sections)
        .where(inArray(schema.sections.courseId, adminCourseIds))
        .groupBy(schema.sections.courseId);
      adminCountMap = new Map(sectionCounts.map((c) => [c.courseId, c.count]));
    }

    return paginate(
      courses.map((c) => ({
        ...c,
        sectionsCount: adminCountMap.get(c.id) ?? 0,
      })),
      limit,
      page,
    );
  }

  async findOne(id: number, studentId?: string) {
    const course = await this.database.query.courses.findFirst({
      where: and(
        eq(schema.courses.id, id),
        eq(schema.courses.isPublished, true),
      ),
      columns: {
        ...PUBLIC_COURSE_CARD_COLUMNS,
        subtitle: true,
        whatYouWillLearn: true,
        requirements: true,
        language: true,
        captions: true,
        discountStartsAt: true,
        discountEndsAt: true,
        hasCertificate: true,
      },
      with: {
        ...PUBLIC_COURSE_CARD_RELATIONS,
        sections: {
          where: eq(schema.sections.isPublished, true),
          orderBy: asc(schema.sections.order),
          columns: {
            id: true,
            title: true,
            description: true,
            order: true,
            isFree: true,
            isAdminCreated: true,
          },
          with: {
            lessons: {
              where: eq(schema.lessons.isPublished, true),
              orderBy: asc(schema.lessons.order),
              columns: {
                id: true,
                title: true,
                description: true,
                order: true,
                type: true,
                isFreePreview: true,
                isAdminCreated: true,
                videoUrl: true,
                videoDuration: true,
              },
            },
          },
        },
      },
    });

    if (!course) throw new NotFoundException();

    course.sections = course.sections.map((section) => ({
      ...section,
      lessons: section.lessons.map((lesson) => ({
        ...lesson,
        videoUrl:
          lesson.isFreePreview || section.isFree ? lesson.videoUrl : null,
      })),
    }));

    let totalDurationSeconds = 0;
    let lecturesCount = 0;
    let articlesCount = 0;
    for (const section of course.sections) {
      for (const lesson of section.lessons) {
        totalDurationSeconds += lesson.videoDuration ?? 0;
        lecturesCount++;
        if (lesson.type === 'article') articlesCount++;
      }
    }

    const ratingRows = await this.database
      .select({
        rating: schema.reviews.rating,
        count: count(),
      })
      .from(schema.reviews)
      .where(eq(schema.reviews.courseId, id))
      .groupBy(schema.reviews.rating);

    const reviews = await this.database.query.reviews.findMany({
      where: and(
        eq(schema.reviews.courseId, id),
        eq(schema.reviews.isPublished, true),
      ),
      columns: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
      },
      with: { student: { columns: { id: true, name: true } } },
      orderBy: desc(schema.reviews.createdAt),
    });

    const featuredReview =
      reviews.slice().sort((a, b) => {
        if (b.rating !== a.rating) return b.rating - a.rating;
        const aHasComment = a.comment ? 1 : 0;
        const bHasComment = b.comment ? 1 : 0;
        if (bHasComment !== aHasComment) return bHasComment - aHasComment;
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      })[0] ?? null;

    const ratingBreakdown: Record<1 | 2 | 3 | 4 | 5, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };
    let reviewsCount = 0;
    let weightedSum = 0;
    for (const row of ratingRows) {
      const star = row.rating as 1 | 2 | 3 | 4 | 5;
      ratingBreakdown[star] = row.count;
      reviewsCount += row.count;
      weightedSum += star * row.count;
    }

    const avgRating = reviewsCount > 0 ? weightedSum / reviewsCount : null;

    const ratingDistribution: Record<string, number> = {};
    for (const row of ratingRows) {
      const star = row.rating as 1 | 2 | 3 | 4 | 5;
      ratingDistribution[String(star)] =
        reviewsCount > 0 ? Math.round((row.count / reviewsCount) * 100) : 0;
    }
    for (let i = 1; i <= 5; i++) {
      if (!ratingDistribution[String(i)]) ratingDistribution[String(i)] = 0;
    }

    const teacherId = course.teacher.id;

    const [enrolledRow] = await this.database
      .select({ count: count() })
      .from(schema.enrollments)
      .where(
        and(
          eq(schema.enrollments.courseId, id),
          inArray(schema.enrollments.status, ACTIVE_ENROLLMENT_STATUSES),
        ),
      );

    const [
      {
        bio,
        headline,
        rating: instructorRating,
        reviewsCount: instructorReviewsCount,
        studentsCount: instructorStudentsCount,
        coursesCount: instructorCoursesCount,
      },
      resourcesCount,
      myEnrollment,
    ] = await Promise.all([
      this.instructorPublicProfile.getPublicProfile(teacherId),
      this.resourcesService.countForCourse(id),
      studentId
        ? this.database.query.enrollments.findFirst({
            where: and(
              eq(schema.enrollments.courseId, id),
              eq(schema.enrollments.studentId, studentId),
            ),
            columns: { status: true, accessType: true },
          })
        : Promise.resolve(undefined),
    ]);

    const stats = {
      coursesCount: instructorCoursesCount,
      studentsCount: instructorStudentsCount,
      avgRating: instructorRating,
    };

    const instructors = [
      {
        id: course.teacher.id,
        name: course.teacher.name,
        headline,
        image: course.teacher.image,
        bio,
        rating: instructorRating,
        reviewsCount: instructorReviewsCount,
        studentsCount: instructorStudentsCount,
        coursesCount: instructorCoursesCount,
      },
    ];

    const totalDurationMinutes = Math.round(totalDurationSeconds / 60);
    const studentsCount = enrolledRow.count;

    let myEnrollmentStatus: string | null = myEnrollment?.status ?? null;
    if (
      !myEnrollmentStatus &&
      studentId &&
      (await hasPendingVerification(this.database, studentId, id))
    ) {
      myEnrollmentStatus = PENDING_VERIFICATION;
    }
    const myEnrollmentAccessType = myEnrollment?.accessType ?? null;

    return {
      ...course,
      teacher: {
        ...course.teacher,
        bio,
        stats,
      },
      sectionsCount: course.sections.length,
      totalDurationSeconds,
      totalDurationMinutes,
      resourcesCount,
      avgRating,
      reviewsCount,
      ratingsCount: reviewsCount,
      studentsCount,
      ratingBreakdown,
      ratingDistribution,
      featuredReview,
      enrolledCount: studentsCount,
      reviews,
      lecturesCount,
      articlesCount,
      hasCertificate: course.hasCertificate,
      instructors,
      myEnrollmentStatus,
      myEnrollmentAccessType,
    };
  }

  async findRelated(id: number, limit = 8) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: { categoryId: true },
    });
    if (!course || course.categoryId === null) return [];

    const courses = await this.database.query.courses.findMany({
      where: and(
        eq(schema.courses.categoryId, course.categoryId),
        eq(schema.courses.isPublished, true),
        ne(schema.courses.id, id),
      ),
      orderBy: [
        desc(schema.courses.isFeatured),
        desc(schema.courses.createdAt),
      ],
      limit,
      columns: PUBLIC_COURSE_CARD_COLUMNS,
      with: PUBLIC_COURSE_CARD_RELATIONS,
    });

    return this.enrichCourseCards(courses);
  }

  async findOneForInstructor(id: number, session: UserSession) {
    const instructorId = this.instructorContext.resolveInstructorId(session);
    const course = await this.database.query.courses.findFirst({
      where: and(
        eq(schema.courses.id, id),
        eq(schema.courses.teacherId, instructorId),
      ),
      columns: STAFF_COURSE_COLUMNS,
      with: { ...STAFF_COURSE_RELATIONS, sections: { columns: { id: true } } },
    });

    if (!course) throw new NotFoundException();
    const { sections, ...rest } = course;
    return { ...rest, sectionsCount: sections.length };
  }

  async findOneForAdmin(id: number) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: STAFF_COURSE_COLUMNS,
      with: {
        ...STAFF_COURSE_RELATIONS,
        sections: {
          columns: {
            id: true,
            slug: true,
            title: true,
            isPublished: true,
            order: true,
            isFree: true,
            description: true,
          },
        },
      },
    });

    if (!course) throw new NotFoundException();
    return { ...course, sectionsCount: course.sections.length };
  }

  private async syncWholeCourseBundlePrice(
    tx: Pick<NodePgDatabase<typeof schema>, 'select' | 'update'>,
    courseId: number,
    effectivePrice: number,
  ): Promise<void> {
    const bundles = await tx
      .select({ id: schema.moduleBundles.id })
      .from(schema.moduleBundles)
      .where(eq(schema.moduleBundles.courseId, courseId));

    if (bundles.length !== 1) return;

    const [tally] = await tx
      .select({
        total: count(),
        bundled: sql<number>`COUNT(*) FILTER (WHERE ${schema.courseModules.bundleId} = ${bundles[0].id})`,
      })
      .from(schema.courseModules)
      .where(eq(schema.courseModules.courseId, courseId));

    if (!tally || Number(tally.total) === 0) return;
    if (Number(tally.total) !== Number(tally.bundled)) return;

    await tx
      .update(schema.moduleBundles)
      .set({ price: effectivePrice.toFixed(2) })
      .where(eq(schema.moduleBundles.id, bundles[0].id));
  }

  async update(
    id: number,
    updateCourseDto: UpdateCourseDto,
    session: UserSession,
  ) {
    const {
      title,
      price,
      discountedPrice,
      isPublished,
      discountStartsAt,
      discountEndsAt,
      startTime,
      endTime,
      startHour,
      endHour,
      ...rest
    } = updateCourseDto;

    const existingCourse = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: {
        isPublished: true,
        teacherId: true,
        isFree: true,
        price: true,
        discountedPrice: true,
        discountStartsAt: true,
        discountEndsAt: true,
      },
    });

    if (!existingCourse) throw new NotFoundException();

    const isAdmin = this.authorizationService.isAdmin(session);
    const instructorId = isAdmin
      ? null
      : this.instructorContext.tryResolveInstructorId(session);

    if (!isAdmin && existingCourse.teacherId !== instructorId) {
      throw new NotFoundException();
    }

    await this.assertCourseInScope(session, id);

    if (isPublished !== undefined && !isAdmin) {
      throw new ForbiddenException(
        'Only an admin can publish or unpublish a course',
      );
    }

    let newSlug: string | undefined;
    if (title) {
      newSlug = slugify(title, { lower: true });
      const slugConflict = await this.database.query.courses.findFirst({
        where: and(
          eq(schema.courses.slug, newSlug),
          sql`${schema.courses.id} != ${id}`,
        ),
        columns: { id: true },
      });
      if (slugConflict) {
        throw new ConflictException('A course with this title already exists');
      }
    }

    const shouldNotify = isPublished === true && !existingCourse.isPublished;
    const shouldNotifyUnpublish =
      isPublished === false && existingCourse.isPublished;

    const touchesPricing =
      rest.isFree !== undefined ||
      price !== undefined ||
      discountedPrice !== undefined ||
      discountStartsAt !== undefined ||
      discountEndsAt !== undefined;

    let pricingPayload: Partial<typeof schema.courses.$inferInsert> = {
      ...(price !== undefined && { price: price?.toString() }),
      ...(discountedPrice !== undefined && {
        discountedPrice: discountedPrice?.toString(),
      }),
    };
    let cascadeFreeToSections = false;

    if (touchesPricing) {
      assertCoursePricingUnlocked(existingCourse.isPublished, existingCourse, {
        isFree: rest.isFree,
        price,
        discountedPrice,
        discountStartsAt,
        discountEndsAt,
      });

      const effectiveIsFree = rest.isFree ?? existingCourse.isFree;
      const normalized = normalizeCoursePricing(
        effectiveIsFree,
        price !== undefined ? price : existingCourse.price,
        discountedPrice !== undefined
          ? discountedPrice
          : existingCourse.discountedPrice,
      );
      const discountWindow = normalizeDiscountWindow(
        normalized.discountedPrice,
        discountStartsAt !== undefined
          ? discountStartsAt
          : existingCourse.discountStartsAt,
        discountEndsAt !== undefined
          ? discountEndsAt
          : existingCourse.discountEndsAt,
      );
      pricingPayload = {
        isFree: normalized.isFree,
        price: normalized.price.toString(),
        discountedPrice: normalized.discountedPrice.toString(),
        discountStartsAt: discountWindow.discountStartsAt,
        discountEndsAt: discountWindow.discountEndsAt,
      };
      cascadeFreeToSections = normalized.isFree;
    }

    const payload: Partial<typeof schema.courses.$inferInsert> = {
      ...rest,
      ...(title && { title, slug: newSlug }),
      ...pricingPayload,
      ...(startTime !== undefined && {
        startTime: startTime ? new Date(startTime) : null,
      }),
      ...(endTime !== undefined && {
        endTime: endTime ? new Date(endTime) : null,
      }),
      ...(startHour !== undefined && {
        startHour: startHour ? startHour : null,
      }),
      ...(endHour !== undefined && {
        endHour: endHour ? endHour : null,
      }),
      isPublished,
    };

    const updatedCourse = await this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(schema.courses)
        .set(payload)
        .where(eq(schema.courses.id, id))
        .returning();

      if (!row) throw new NotFoundException();

      if (cascadeFreeToSections) {
        await tx
          .update(schema.sections)
          .set({ isFree: true, price: null })
          .where(eq(schema.sections.courseId, id));
      }

      if (touchesPricing) {
        await this.syncWholeCourseBundlePrice(
          tx,
          id,
          resolveEffectivePrice(row.price, row.discountedPrice),
        );
      }

      return row;
    });

    if (shouldNotify || shouldNotifyUnpublish) {
      const studentIds =
        await this.studentAccess.getCourseAudienceStudentIds(id);

      this.eventEmitter.emit(
        shouldNotify ? 'course.published' : 'course.unpublished',
        {
          courseId: id,
          teacherId: updatedCourse.teacherId,
          title: updatedCourse.title,
          studentIds,
        },
      );
    }

    return { id: id, message: 'Course updated' };
  }

  async remove(id: number, session: UserSession) {
    const existingCourse = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: { teacherId: true },
    });

    if (!existingCourse) throw new NotFoundException();

    const isAdmin = this.authorizationService.isAdmin(session);
    const instructorId = isAdmin
      ? null
      : this.instructorContext.tryResolveInstructorId(session);

    if (!isAdmin && existingCourse.teacherId !== instructorId) {
      throw new NotFoundException();
    }

    await this.assertCourseInScope(session, id);

    const [deletedCourse] = await this.database
      .delete(schema.courses)
      .where(eq(schema.courses.id, id))
      .returning();

    if (!deletedCourse) throw new NotFoundException();

    return { success: true };
  }

  private resolveOrderBy(sortBy: CoursesQueryParams['sortBy']) {
    switch (sortBy) {
      case 'popular':
        return desc(schema.courses.id);
      case 'trending':
        return desc(schema.courses.id);
      case 'newest':
      default:
        return desc(schema.courses.createdAt);
    }
  }

  private resolveStaffOrderBy(params: {
    sortField?: 'title' | 'price' | 'createdAt' | 'status';
    sortOrder?: 'asc' | 'desc';
    sortBy?: CoursesQueryParams['sortBy'];
  }) {
    if (params.sortField) {
      const column = STAFF_COURSE_SORT_COLUMNS[params.sortField];
      return params.sortOrder === 'asc' ? asc(column) : desc(column);
    }
    return this.resolveOrderBy(params.sortBy);
  }
}
