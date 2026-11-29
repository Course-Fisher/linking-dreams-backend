import {
  courseRunStatusCondition,
  type CourseRunStatus,
} from './course-run-status';
import { visibleToStudents } from '@modules/live-classes/course-modules/module-type.util';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ShowcaseRailKey } from './showcase/dto/set-showcase-rail.dto';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import slugify from 'slugify';

import { EventEmitter2 } from '@nestjs/event-emitter';
import { sanitizeRichText } from '@utils/rich-text.util';
import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import { ConfigService } from '@nestjs/config';
import { StorageService } from '@storage/storage.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { paginate } from '@utils/pagination.util';
import {
  PENDING_VERIFICATION,
  findPendingPayment,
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
  ACTIVE_ENROLLMENT_STATUSES,
  computeLabels,
  promotionalVideoKind,
  publicVisibilityCondition,
  resolvePublicPrice,
} from './course-showcase';
import {
  courseDateBoundary,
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
  runStatus?: CourseRunStatus;
  page?: number;
  limit?: number;
  categoryId?: number;
  categoryIds?: number[];
  teacherId?: string;
  isFeatured?: boolean;
  level?: 'beginner' | 'intermediate' | 'advanced';
  type?: CourseType;
  sortBy?: 'newest' | 'popular' | 'trending' | 'top_rated';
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
  discountStartsAt: true,
  discountEndsAt: true,
  isValueForMoney: true,
  labelOverride: true,
  totalSeats: true,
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
  isHiddenFromApp: true,
  includes: true,
  defaultLocation: true,
  defaultReportingTime: true,
} as const;

const STAFF_COURSE_RELATIONS = {
  category: {
    columns: { id: true, slug: true, title: true, description: true },
  },
  teacher: { columns: { id: true, name: true, email: true } },
} as const;

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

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
    private readonly storage: StorageService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly config: ConfigService,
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
      {
        startTime: courseDateBoundary(startTime, 'start'),
        endTime: courseDateBoundary(endTime, 'end'),
        startHour,
        endHour,
      },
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
          ...(createRest.description !== undefined && {
            description: sanitizeRichText(createRest.description),
          }),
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
    categoryIds?: number[];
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
    if (params.categoryIds && params.categoryIds.length > 0)
      conditions.push(inArray(schema.courses.categoryId, params.categoryIds));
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
        sql`${schema.courses.title} ILIKE ${`%${escapeLike(params.search)}%`}`,
      );

    return conditions;
  }

  async expandCategoryIds(ids: number[]): Promise<number[]> {
    if (ids.length === 0) return [];
    const result = await this.database.execute<{ id: number }>(sql`
      WITH RECURSIVE tree AS (
        SELECT id FROM ${schema.categories} WHERE id IN (${sql.join(
          ids.map((id) => sql`${id}`),
          sql`, `,
        )})
        UNION
        SELECT c.id FROM ${schema.categories} c JOIN tree t ON c.parent_id = t.id
      )
      SELECT id FROM tree
    `);
    return result.rows.map((r) => Number(r.id));
  }

  async findAll(params: CoursesQueryParams) {
    const scopeIds = [
      ...(params.categoryIds ?? []),
      ...(params.categoryId !== undefined ? [params.categoryId] : []),
    ];
    const categoryIds =
      scopeIds.length > 0 ? await this.expandCategoryIds(scopeIds) : undefined;
    const {
      search,
      page = 1,
      limit = 10,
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
        reviewsCount: sql<number>`COUNT(*)`.as('reviews_count'),
      })
      .from(schema.reviews)
      .groupBy(schema.reviews.courseId)
      .as('rating_agg');

    const conditions: SQL[] = [
      publicVisibilityCondition(),
      ...this.buildCourseFilterConditions({
        categoryIds,
        teacherId,
        isFeatured,
        level,
        type,
      }),
    ];

    const words = (search ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8);
    for (const word of words) {
      const likeAnywhere = `%${escapeLike(word)}%`;
      conditions.push(
        sql`(${schema.courses.title} ILIKE ${likeAnywhere}
          OR ${schema.courses.subtitle} ILIKE ${likeAnywhere}
          OR ${schema.courses.description} ILIKE ${likeAnywhere}
          OR EXISTS (SELECT 1 FROM categories search_category LEFT JOIN categories search_parent ON search_parent.id = search_category.parent_id WHERE search_category.id = ${schema.courses.categoryId} AND (search_category.title ILIKE ${likeAnywhere} OR search_parent.title ILIKE ${likeAnywhere}))
          OR EXISTS (SELECT 1 FROM ${schema.user} WHERE ${schema.user.id} = ${schema.courses.teacherId} AND ${schema.user.name} ILIKE ${likeAnywhere}))`,
      );
    }

    const payablePrice = sql`CASE WHEN ${schema.courses.isFree} THEN 0 ELSE COALESCE(NULLIF(${schema.courses.discountedPrice}::numeric, 0), ${schema.courses.price}::numeric, 0) END`;
    if (minPrice !== undefined)
      conditions.push(sql`${payablePrice} >= ${minPrice}`);
    if (maxPrice !== undefined)
      conditions.push(sql`${payablePrice} <= ${maxPrice}`);
    if (minRating !== undefined)
      conditions.push(
        sql`COALESCE(${ratingAgg.avgRating}, 0)::numeric >= ${minRating}`,
      );

    const primaryOrder =
      sortBy === 'popular'
        ? desc(sql`COALESCE(${enrollmentAgg.total}, 0)`)
        : sortBy === 'trending'
          ? desc(sql`COALESCE(${enrollmentAgg.recent}, 0)`)
          : sortBy === 'top_rated'
            ? desc(
                sql`((COALESCE(${ratingAgg.reviewsCount}, 0) * COALESCE(${ratingAgg.avgRating}, 0)::numeric) + 5 * 3.5) / (COALESCE(${ratingAgg.reviewsCount}, 0) + 5)`,
              )
            : desc(schema.courses.createdAt);

    const orderBy: SQL[] = [
      ...(words.length > 0
        ? [
            sql`CASE WHEN ${schema.courses.title} ILIKE ${`${escapeLike(words[0])}%`} THEN 0 WHEN ${schema.courses.title} ILIKE ${`%${escapeLike(words[0])}%`} THEN 1 ELSE 2 END`,
          ]
        : []),
      primaryOrder,
      desc(schema.courses.createdAt),
      desc(schema.courses.id),
    ];

    const [{ total }] = await this.database
      .select({ total: count() })
      .from(schema.courses)
      .leftJoin(enrollmentAgg, eq(schema.courses.id, enrollmentAgg.courseId))
      .leftJoin(ratingAgg, eq(schema.courses.id, ratingAgg.courseId))
      .where(and(...conditions));

    const idRows = await this.database
      .select({ id: schema.courses.id })
      .from(schema.courses)
      .leftJoin(enrollmentAgg, eq(schema.courses.id, enrollmentAgg.courseId))
      .leftJoin(ratingAgg, eq(schema.courses.id, ratingAgg.courseId))
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(limit + 1)
      .offset(offset);

    if (idRows.length === 0) return { ...paginate([], limit, page), total };

    const cards = await this.loadCardsInOrder(idRows.map((r) => r.id));
    return { ...paginate(cards, limit, page), total };
  }

  private async loadCardsInOrder(ids: number[]) {
    if (ids.length === 0) return [];
    const courses = await this.database.query.courses.findMany({
      where: inArray(schema.courses.id, ids),
      columns: PUBLIC_COURSE_CARD_COLUMNS,
      with: PUBLIC_COURSE_CARD_RELATIONS,
    });
    const courseById = new Map(courses.map((c) => [c.id, c]));
    const ordered = ids
      .map((id) => courseById.get(id))
      .filter((c): c is NonNullable<typeof c> => c !== undefined);
    return this.enrichCourseCards(ordered);
  }

  private async getInterestCategories(studentId: string) {
    return this.database
      .select({
        id: schema.categories.id,
        slug: schema.categories.slug,
        title: schema.categories.title,
        thumbnail: schema.categories.thumbnail,
      })
      .from(schema.studentCategoryPreferences)
      .innerJoin(
        schema.categories,
        eq(schema.studentCategoryPreferences.categoryId, schema.categories.id),
      )
      .where(eq(schema.studentCategoryPreferences.studentId, studentId));
  }

  private async pinnedRailIds(opts: {
    key: ShowcaseRailKey;
    categoryIds: number[];
    limit: number;
    excludeCourseIds: number[];
    keepGlobalPins?: boolean;
  }) {
    const { key, limit, excludeCourseIds, categoryIds } = opts;

    const pinnedRows = await this.database
      .select({
        courseId: schema.showcaseRailCourses.courseId,
        railCategoryId: schema.showcaseRails.categoryId,
      })
      .from(schema.showcaseRailCourses)
      .innerJoin(
        schema.showcaseRails,
        eq(schema.showcaseRailCourses.railId, schema.showcaseRails.id),
      )
      .where(
        and(
          sql`${schema.showcaseRails.key}::text = ${key}`,
          eq(schema.showcaseRails.isActive, true),
          categoryIds.length > 0
            ? or(
                isNull(schema.showcaseRails.categoryId),
                inArray(schema.showcaseRails.categoryId, categoryIds),
              )
            : isNull(schema.showcaseRails.categoryId),
        ),
      )
      .orderBy(
        sql`(${schema.showcaseRails.categoryId} IS NULL)`,
        asc(schema.showcaseRailCourses.position),
        asc(schema.showcaseRailCourses.id),
      );

    const excluded = new Set(excludeCourseIds);
    const pinnedIds = [...new Set(pinnedRows.map((r) => r.courseId))].filter(
      (id) => !excluded.has(id),
    );

    const visiblePinned = pinnedIds.length
      ? await this.database
          .select({
            id: schema.courses.id,
            categoryId: schema.courses.categoryId,
          })
          .from(schema.courses)
          .where(
            and(
              inArray(schema.courses.id, pinnedIds),
              publicVisibilityCondition(),
            ),
          )
      : [];
    const scopedCategoryIds = new Set(categoryIds);
    const categoryPinned = new Set(
      pinnedRows
        .filter((r) => r.railCategoryId !== null)
        .map((r) => r.courseId),
    );
    const visibleSet = new Set(
      visiblePinned
        .filter(
          (r) =>
            scopedCategoryIds.size === 0 ||
            opts.keepGlobalPins ||
            categoryPinned.has(r.id) ||
            (r.categoryId !== null && scopedCategoryIds.has(r.categoryId)),
        )
        .map((r) => r.id),
    );
    return pinnedIds.filter((id) => visibleSet.has(id)).slice(0, limit);
  }

  private async sortedRail(opts: {
    key: ShowcaseRailKey;
    sortBy: 'popular' | 'trending' | 'top_rated';
    categoryIds: number[];
    limit: number;
  }) {
    const { key, sortBy, limit } = opts;
    const pinnedIds = await this.pinnedRailIds({
      key,
      categoryIds: await this.expandCategoryIds(opts.categoryIds),
      limit,
      excludeCourseIds: [],
    });
    const [pinned, auto] = await Promise.all([
      this.loadCardsInOrder(pinnedIds),
      this.findAll({
        categoryIds: opts.categoryIds,
        sortBy,
        limit: limit + pinnedIds.length,
      }),
    ]);
    const pinnedSet = new Set(pinnedIds);
    return [...pinned, ...auto.data.filter((c) => !pinnedSet.has(c.id))].slice(
      0,
      limit,
    );
  }

  private async relatedCategories(scopeIds: number[], limit = 2) {
    if (scopeIds.length === 0) return [];
    const scoped = await this.database
      .select({ parentId: schema.categories.parentId })
      .from(schema.categories)
      .where(inArray(schema.categories.id, scopeIds));
    const parentIds = [
      ...new Set(
        scoped.map((c) => c.parentId).filter((id): id is number => id !== null),
      ),
    ];
    const includesTopLevel = scoped.some((c) => c.parentId === null);
    const excluded = await this.expandCategoryIds(scopeIds);

    const siblingCondition = or(
      parentIds.length > 0
        ? inArray(schema.categories.parentId, parentIds)
        : undefined,
      includesTopLevel ? isNull(schema.categories.parentId) : undefined,
    );
    if (!siblingCondition) return [];

    return this.database
      .select({ id: schema.categories.id, title: schema.categories.title })
      .from(schema.categories)
      .where(
        and(
          siblingCondition,
          notInArray(schema.categories.id, excluded),
          sql`EXISTS (SELECT 1 FROM ${schema.courses} WHERE ${schema.courses.categoryId} = ${schema.categories.id} AND ${publicVisibilityCondition()})`,
        ),
      )
      .orderBy(asc(schema.categories.title))
      .limit(limit);
  }

  private async curatedRail(opts: {
    key: ShowcaseRailKey;
    categoryIds: number[];
    limit: number;
    excludeCourseIds: number[];
    autoConditions?: SQL[];
    autoOrder: SQL[];
  }) {
    const { key, limit, excludeCourseIds } = opts;
    const categoryIds = await this.expandCategoryIds(opts.categoryIds);
    const ids = await this.pinnedRailIds({
      key,
      categoryIds,
      limit,
      excludeCourseIds,
      keepGlobalPins: true,
    });

    if (ids.length < limit) {
      const taken = [...excludeCourseIds, ...ids];
      const autoRows = await this.database
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(
          and(
            publicVisibilityCondition(),
            ...(categoryIds.length > 0
              ? [inArray(schema.courses.categoryId, categoryIds)]
              : []),
            ...(opts.autoConditions ?? []),
            ...(taken.length > 0 ? [notInArray(schema.courses.id, taken)] : []),
          ),
        )
        .orderBy(...opts.autoOrder)
        .limit(limit - ids.length);
      ids.push(...autoRows.map((r) => r.id));
    }

    return this.loadCardsInOrder(ids);
  }

  async findRecommended(
    session: UserSession | null,
    limit = 10,
    categoryId?: number,
  ) {
    const studentId = session?.user?.id;

    const [interests, enrolledCategories, myEnrollments] = studentId
      ? await Promise.all([
          this.getInterestCategories(studentId),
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
            .where(
              and(
                eq(schema.enrollments.studentId, studentId),
                inArray(schema.enrollments.status, ['active', 'completed']),
              ),
            ),
        ])
      : [[], [], []];

    let categoryIds: number[];
    if (categoryId !== undefined) {
      categoryIds = [categoryId];
    } else if (interests.length > 0) {
      categoryIds = interests.map((c) => c.id);
    } else {
      categoryIds = [
        ...new Set(
          enrolledCategories
            .map((c) => c.categoryId)
            .filter((id): id is number => id !== null),
        ),
      ];
    }

    return this.curatedRail({
      key: 'recommended',
      categoryIds,
      limit,
      excludeCourseIds: myEnrollments.map((e) => e.courseId),
      autoOrder: [
        desc(schema.courses.isFeatured),
        desc(schema.courses.createdAt),
        desc(schema.courses.id),
      ],
    });
  }

  async findFeatured(categoryIds: number[], limit = 10) {
    return this.curatedRail({
      key: 'featured',
      categoryIds,
      limit,
      excludeCourseIds: [],
      autoConditions: [eq(schema.courses.isFeatured, true)],
      autoOrder: [desc(schema.courses.createdAt), desc(schema.courses.id)],
    });
  }

  async findShowcase(session: UserSession | null, categoryId?: number) {
    const studentId = session?.user?.id;
    const interests = studentId
      ? await this.getInterestCategories(studentId)
      : [];
    const scopeIds =
      categoryId !== undefined ? [categoryId] : interests.map((c) => c.id);

    const related = await this.relatedCategories(scopeIds);

    const [recommended, popular, topRated, trending, featured, ...relatedRows] =
      await Promise.all([
        this.findRecommended(session, 10, categoryId),
        this.sortedRail({
          key: 'popular',
          sortBy: 'popular',
          categoryIds: scopeIds,
          limit: 10,
        }),
        this.sortedRail({
          key: 'top_rated',
          sortBy: 'top_rated',
          categoryIds: scopeIds,
          limit: 10,
        }),
        this.sortedRail({
          key: 'trending',
          sortBy: 'trending',
          categoryIds: scopeIds,
          limit: 10,
        }),
        this.findFeatured(scopeIds, 10),
        ...related.map((category) =>
          this.sortedRail({
            key: 'related',
            sortBy: 'top_rated',
            categoryIds: [category.id],
            limit: 10,
          }),
        ),
      ]);

    const scopedCategory =
      categoryId !== undefined
        ? await this.database.query.categories.findFirst({
            where: eq(schema.categories.id, categoryId),
            columns: { title: true },
          })
        : undefined;
    const scopeLabel =
      scopedCategory?.title ??
      (categoryId === undefined && interests.length === 1
        ? interests[0].title
        : null);

    return {
      interests,
      selectedCategoryId: categoryId ?? null,
      rails: [
        { key: 'recommended', title: 'Recommended for you' },
        { key: 'featured', title: 'Featured courses' },
        {
          key: 'popular',
          title: scopeLabel ? `Popular in ${scopeLabel}` : 'Popular courses',
        },
        {
          key: 'topRated',
          title: scopeLabel
            ? `Top courses in ${scopeLabel}`
            : 'Top rated courses',
        },
        { key: 'trending', title: 'Trending courses' },
        ...related.map((category, index) => ({
          key: `related${index + 1}`,
          title: `Top courses in ${category.title}`,
        })),
      ],
      recommended,
      popular,
      topRated,
      trending,
      featured,
      related1: relatedRows[0] ?? [],
      related2: relatedRows[1] ?? [],
    };
  }

  private async enrichCourseCards<
    T extends {
      id: number;
      isFree: boolean;
      price: string | null;
      discountedPrice: string | null;
      discountStartsAt: Date | null;
      discountEndsAt: Date | null;
      isValueForMoney: boolean;
      labelOverride:
        'best_seller' | 'hot_new' | 'value_for_money' | 'none' | null;
      totalSeats: number | null;
      createdAt: Date;
    },
  >(courses: T[]) {
    if (courses.length === 0) return [];
    const ids = courses.map((c) => c.id);

    const [trialClasses, sectionCounts, ratings, sales] = await Promise.all([
      this.freeTrialClassCounts(ids),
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
          reviewsCount: sql<number>`COUNT(*)::int`.as('reviews_count'),
        })
        .from(schema.reviews)
        .where(inArray(schema.reviews.courseId, ids))
        .groupBy(schema.reviews.courseId),
      this.database
        .select({
          courseId: schema.enrollments.courseId,
          seatsTaken: sql<number>`COUNT(*) FILTER (WHERE ${schema.enrollments.status} IN ('active', 'completed'))::int`,
          paidSales: sql<number>`COUNT(*) FILTER (WHERE ${schema.enrollments.status} IN ('active', 'completed') AND ${schema.enrollments.accessType} <> 'free')::int`,
          recentPaidSales: sql<number>`COUNT(*) FILTER (WHERE ${schema.enrollments.status} IN ('active', 'completed') AND ${schema.enrollments.accessType} <> 'free' AND ${schema.enrollments.enrolledAt} >= NOW() - INTERVAL '30 days')::int`,
        })
        .from(schema.enrollments)
        .where(inArray(schema.enrollments.courseId, ids))
        .groupBy(schema.enrollments.courseId),
    ]);

    const sectionMap = new Map(sectionCounts.map((s) => [s.courseId, s.count]));
    const ratingMap = new Map(ratings.map((r) => [r.courseId, r]));
    const salesMap = new Map(sales.map((s) => [s.courseId, s]));

    return courses.map((c) => {
      const rating = ratingMap.get(c.id);
      const sale = salesMap.get(c.id);
      const pricing = resolvePublicPrice(c);
      const seatsTaken = sale?.seatsTaken ?? 0;
      return {
        ...c,
        discountedPrice:
          pricing.discountedPrice === null
            ? null
            : pricing.discountedPrice.toFixed(2),
        effectivePrice: pricing.effectivePrice,
        originalPrice: pricing.originalPrice,
        hasDiscount: pricing.hasDiscount,
        freeTrial: this.freeTrialFor(c.isFree, trialClasses.get(c.id)),
        sectionsCount: sectionMap.get(c.id) ?? 0,
        avgRating: rating ? Number(rating.avgRating) : null,
        reviewsCount: rating?.reviewsCount ?? 0,
        seatsLeft:
          c.totalSeats === null ? null : Math.max(c.totalSeats - seatsTaken, 0),
        labels: computeLabels({
          labelOverride: c.labelOverride,
          isValueForMoney: c.isValueForMoney,
          createdAt: c.createdAt,
          paidSales: sale?.paidSales ?? 0,
          recentPaidSales: sale?.recentPaidSales ?? 0,
        }),
      };
    });
  }

  private async freeTrialClassCounts(courseIds: number[]) {
    if (courseIds.length === 0) return new Map<number, number>();
    const rows = await this.database
      .select({
        courseId: schema.moduleBundles.courseId,
        classCount: sql<number>`COUNT(${schema.courseModules.id})::int`,
      })
      .from(schema.moduleBundles)
      .innerJoin(
        schema.courseModules,
        eq(schema.courseModules.bundleId, schema.moduleBundles.id),
      )
      .where(
        and(
          inArray(schema.moduleBundles.courseId, courseIds),
          sql`${schema.moduleBundles.price}::numeric = 0`,
          eq(schema.courseModules.isPublished, true),
          eq(schema.courseModules.type, 'regular'),
        ),
      )
      .groupBy(schema.moduleBundles.courseId);
    return new Map(rows.map((row) => [row.courseId, row.classCount]));
  }

  private async hasUsedFreeTrial(courseId: number, studentId: string) {
    const [row] = await this.database
      .select({ id: schema.moduleEnrollments.id })
      .from(schema.moduleEnrollments)
      .innerJoin(
        schema.courseModules,
        eq(schema.courseModules.id, schema.moduleEnrollments.moduleId),
      )
      .innerJoin(
        schema.moduleBundles,
        eq(schema.moduleBundles.id, schema.courseModules.bundleId),
      )
      .where(
        and(
          eq(schema.moduleEnrollments.studentId, studentId),
          eq(schema.moduleEnrollments.courseId, courseId),
          inArray(schema.moduleEnrollments.status, ['active', 'completed']),
          sql`${schema.moduleBundles.price}::numeric = 0`,
        ),
      )
      .limit(1);
    return !!row;
  }

  private freeTrialFor(isFree: boolean, classCount = 0) {
    const available = !isFree && classCount > 0;
    return { available, classCount: available ? classCount : 0 };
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
      runStatus,
    } = params;

    const offset = (page - 1) * limit;

    const instructorId = this.instructorContext.resolveInstructorId(session);

    const conditions: SQL[] = [
      eq(schema.courses.teacherId, instructorId),
      ...(runStatus ? [courseRunStatusCondition(runStatus)] : []),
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
      teacherId,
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
      teacherId,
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
        isHiddenFromApp: true,
        includes: true,
        defaultLocation: true,
        defaultReportingTime: true,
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

    const lessonsWithVideo = new Set(
      course.sections.flatMap((section) =>
        section.lessons
          .filter((lesson) => !!lesson.videoUrl)
          .map((lesson) => lesson.id),
      ),
    );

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

    const pendingPayment = studentId
      ? await findPendingPayment(this.database, studentId, id)
      : null;
    let myEnrollmentStatus: string | null = myEnrollment?.status ?? null;
    if (!myEnrollmentStatus && pendingPayment?.paymentState === 'in_review') {
      myEnrollmentStatus = PENDING_VERIFICATION;
    }

    const myEnrollmentAccessType = myEnrollment?.accessType ?? null;

    const isEnrolled =
      !!myEnrollment && ['active', 'completed'].includes(myEnrollment.status);
    const isFull =
      course.totalSeats !== null && studentsCount >= course.totalSeats;
    if (!isEnrolled && (course.isHiddenFromApp || isFull)) {
      throw new NotFoundException();
    }

    const hasFullAccess =
      isEnrolled && (myEnrollment?.accessType === 'full' || course.isFree);

    const [classesRow, canReview, myReviewRow, promotionalVideo] =
      await Promise.all([
        this.database
          .select({ count: count() })
          .from(schema.courseModules)
          .where(
            and(eq(schema.courseModules.courseId, id), visibleToStudents()),
          ),
        studentId
          ? this.studentAccess.hasAnyPurchasedAccess(id, studentId)
          : Promise.resolve(false),
        studentId
          ? this.database.query.reviews.findFirst({
              where: and(
                eq(schema.reviews.courseId, id),
                eq(schema.reviews.studentId, studentId),
              ),
              columns: { id: true, rating: true, comment: true },
            })
          : Promise.resolve(undefined),
        Promise.resolve(this.storage.signUrl(course.promotionalVideo)),
      ]);

    const sections = await Promise.all(
      course.sections.map(async (section) => ({
        ...section,
        lessons: await Promise.all(
          section.lessons.map(async (lesson) => ({
            ...lesson,
            videoUrl: lesson.videoUrl
              ? await this.storage.signUrl(lesson.videoUrl)
              : null,
            isLocked: !(
              lesson.isFreePreview ||
              section.isFree ||
              hasFullAccess
            ),
            hasVideo: lessonsWithVideo.has(lesson.id),
          })),
        ),
      })),
    );

    const liveClassesCount = classesRow[0]?.count ?? 0;
    const courseIncludes: string[] = [];
    if (totalDurationMinutes > 0)
      courseIncludes.push(
        `${(totalDurationMinutes / 60).toFixed(1)} hours on-demand video`,
      );
    if (liveClassesCount > 0)
      courseIncludes.push(`${liveClassesCount} live classes`);
    if (lecturesCount > 0) courseIncludes.push(`${lecturesCount} lectures`);
    if (articlesCount > 0) courseIncludes.push(`${articlesCount} articles`);
    if (resourcesCount > 0)
      courseIncludes.push(`${resourcesCount} downloadable resources`);
    if (course.hasCertificate) courseIncludes.push('Certificate of completion');
    courseIncludes.push(...(course.includes ?? []));

    const pricing = resolvePublicPrice(course);
    const frontendUrl = this.config.get<string>('FRONTEND_URL') ?? '';
    const [trialClasses, trialUsed] = await Promise.all([
      this.freeTrialClassCounts([id]),
      studentId ? this.hasUsedFreeTrial(id, studentId) : false,
    ]);

    return {
      ...course,
      sections,
      promotionalVideo,
      promotionalVideoKind: promotionalVideoKind(course.promotionalVideo),
      freeTrial: {
        ...this.freeTrialFor(course.isFree, trialClasses.get(id)),
        used: trialUsed,
      },
      discountedPrice:
        pricing.discountedPrice === null
          ? null
          : pricing.discountedPrice.toFixed(2),
      effectivePrice: pricing.effectivePrice,
      originalPrice: pricing.originalPrice,
      hasDiscount: pricing.hasDiscount,
      seatsLeft:
        course.totalSeats === null
          ? null
          : Math.max(course.totalSeats - studentsCount, 0),
      courseIncludes,
      canReview: canReview && !myReviewRow,
      myReview: myReviewRow ?? null,
      shareUrl: `${frontendUrl}/courses/${course.slug}`,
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
      pendingPayment,
    };
  }

  async findRelated(id: number, limit = 8) {
    const course = await this.database.query.courses.findFirst({
      where: eq(schema.courses.id, id),
      columns: { categoryId: true },
    });
    if (!course) return [];

    const alsoBought = await this.database.execute<{ course_id: number }>(sql`
      SELECT e2.course_id
      FROM ${schema.enrollments} e1
      JOIN ${schema.enrollments} e2
        ON e2.student_id = e1.student_id AND e2.course_id <> e1.course_id
      JOIN ${schema.courses} c ON c.id = e2.course_id
      WHERE e1.course_id = ${id}
        AND e1.status IN ('active', 'completed')
        AND e2.status IN ('active', 'completed')
      GROUP BY e2.course_id
      ORDER BY COUNT(*) DESC
      LIMIT ${limit}
    `);
    const coIds = alsoBought.rows.map((r) => Number(r.course_id));

    const visibleCo = coIds.length
      ? await this.database
          .select({ id: schema.courses.id })
          .from(schema.courses)
          .where(
            and(inArray(schema.courses.id, coIds), publicVisibilityCondition()),
          )
      : [];
    const visibleCoSet = new Set(visibleCo.map((r) => r.id));
    const ids = coIds.filter((cid) => visibleCoSet.has(cid));

    if (ids.length < limit && course.categoryId !== null) {
      const sameCategory = await this.database
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(
          and(
            eq(schema.courses.categoryId, course.categoryId),
            publicVisibilityCondition(),
            notInArray(schema.courses.id, [id, ...ids]),
          ),
        )
        .orderBy(
          desc(schema.courses.isFeatured),
          desc(schema.courses.createdAt),
          desc(schema.courses.id),
        )
        .limit(limit - ids.length);
      ids.push(...sameCategory.map((r) => r.id));
    }

    return this.loadCardsInOrder(ids);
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
      ...(rest.description !== undefined && {
        description: sanitizeRichText(rest.description),
      }),
      ...(title && { title, slug: newSlug }),
      ...pricingPayload,
      ...(startTime !== undefined && {
        startTime: startTime
          ? new Date(courseDateBoundary(startTime, 'start')!)
          : null,
      }),
      ...(endTime !== undefined && {
        endTime: endTime ? new Date(courseDateBoundary(endTime, 'end')!) : null,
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
      this.eventEmitter.emit(
        shouldNotify ? 'course.published' : 'course.unpublished',
        {
          courseId: id,
          teacherId: updatedCourse.teacherId,
          title: updatedCourse.title,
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
