import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';
import {
  SQL,
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { DATABASE_CONNECTION } from '@db/database-connection';
import { schema } from '@db/schema';
import {
  ACADEMIC_BACKGROUNDS,
  OCCUPATIONS,
  REQUIRED_PROFILE_FIELDS,
} from './student-profile-options';
import { StorageService } from '@storage/storage.service';
import { paginate } from '@utils/pagination.util';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { StudentsQueryDto } from './dto/students-query.dto';
import { MemberScopeService } from '@shared/member-scope.service';
import { PLATFORM_ORG_SLUG } from '@config/auth';
import { AuthorizationService } from '@shared/authorization.service';
import { InstructorContextService } from '@shared/instructor-context.service';
import { UpdateStudentProfileDto } from './dto/update-student-profile.dto';
import { SetStudentPreferencesDto } from './dto/set-student-preferences.dto';
import { AttendanceService } from '@modules/learning/attendance/attendance.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { AssignmentSubmissionsService } from '@modules/courses/assignments/assignment-submissions.service';

type ScopedStudentIds = ReturnType<MemberScopeService['studentIdsWhere']>;

interface AdminStudentsQueryParams extends StudentsQueryDto {
  scopedStudentIds?: ScopedStudentIds;
}

const MY_PROFILE_FIELDS = {
  id: schema.user.id,
  name: schema.user.name,
  email: schema.user.email,
  image: schema.user.image,
  phoneNumber: schema.user.phoneNumber,
  phoneNumberVerified: schema.user.phoneNumberVerified,
  whatsappNumber: schema.user.whatsappNumber,
  dateOfBirth: schema.user.dateOfBirth,
  academic: schema.user.academic,
  address: schema.user.address,
  currentAddress: schema.user.currentAddress,
  homeAddress: schema.user.homeAddress,
  occupation: schema.user.occupation,
  bio: schema.user.bio,
  interestsPromptedAt: schema.user.interestsPromptedAt,
} as const;

const STUDENT_FIELDS = {
  id: schema.user.id,
  name: schema.user.name,
  email: schema.user.email,
  image: schema.user.image,
  createdAt: schema.user.createdAt,
  banned: schema.user.banned,
  banReason: schema.user.banReason,
  banExpires: schema.user.banExpires,
} as const;

const STUDENT_FIELDS_WITH_CRN = {
  ...STUDENT_FIELDS,
  crn: schema.enrollments.crn,
  status: schema.enrollments.status,
  enrolledAt: schema.enrollments.enrolledAt,
  accessType: schema.enrollments.accessType,
} as const;

export interface CourseStudentsParams {
  page?: number;
  limit?: number;
  search?: string;
  sectionId?: number;
}

@Injectable()
export class StudentsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
    private readonly authorizationService: AuthorizationService,
    private readonly instructorContext: InstructorContextService,
    private readonly attendanceService: AttendanceService,
    private readonly studentCourseAccess: StudentCourseAccessService,
    private readonly assignmentSubmissions: AssignmentSubmissionsService,
    private readonly storage: StorageService,
  ) {}

  async getMyProfile(session: UserSession) {
    const [profile] = await this.database
      .select(MY_PROFILE_FIELDS)
      .from(schema.user)
      .where(eq(schema.user.id, session.user.id))
      .limit(1);

    if (!profile) {
      throw new NotFoundException();
    }

    return this.withCompleteness(profile);
  }

  async updateMyProfile(dto: UpdateStudentProfileDto, session: UserSession) {
    const [current] = await this.database
      .select({ phoneNumber: schema.user.phoneNumber })
      .from(schema.user)
      .where(eq(schema.user.id, session.user.id))
      .limit(1);
    if (!current) throw new NotFoundException();

    const phoneChanged =
      dto.phoneNumber !== undefined && dto.phoneNumber !== current.phoneNumber;

    const [updated] = await this.database
      .update(schema.user)
      .set({
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.phoneNumber !== undefined && { phoneNumber: dto.phoneNumber }),
        ...(phoneChanged && { phoneNumberVerified: false }),
        ...(dto.whatsappNumber !== undefined && {
          whatsappNumber: dto.whatsappNumber,
        }),
        ...(dto.dateOfBirth !== undefined && { dateOfBirth: dto.dateOfBirth }),
        ...(dto.academic !== undefined && { academic: dto.academic }),
        ...(dto.address !== undefined && { address: dto.address }),
        ...((dto.currentAddress ?? dto.address) !== undefined && {
          currentAddress: dto.currentAddress ?? dto.address,
        }),
        ...(dto.homeAddress !== undefined && { homeAddress: dto.homeAddress }),
        ...(dto.occupation !== undefined && { occupation: dto.occupation }),
        ...(dto.bio !== undefined && { bio: dto.bio }),
      })
      .where(eq(schema.user.id, session.user.id))
      .returning(MY_PROFILE_FIELDS);

    if (!updated) {
      throw new NotFoundException();
    }

    return this.withCompleteness(updated);
  }

  getProfileOptions() {
    return {
      academicBackgrounds: ACADEMIC_BACKGROUNDS,
      occupations: OCCUPATIONS,
    };
  }

  // isProfileComplete stays phone-only because enrollment depends on it;
  // missingFields lists every starred field the app form still needs.
  private withCompleteness<
    T extends {
      name: string | null;
      phoneNumber: string | null;
      dateOfBirth: string | null;
      academic: string | null;
      address: string | null;
      currentAddress: string | null;
      homeAddress: string | null;
      interestsPromptedAt: Date | null;
    },
  >(profile: T) {
    const filled = (value: string | null) => Boolean(value?.trim());
    const values: Record<(typeof REQUIRED_PROFILE_FIELDS)[number], boolean> = {
      name: filled(profile.name),
      phoneNumber: filled(profile.phoneNumber),
      dateOfBirth: filled(profile.dateOfBirth),
      academic: filled(profile.academic),
      currentAddress: filled(profile.currentAddress ?? profile.address),
      homeAddress: filled(profile.homeAddress),
    };

    return {
      ...profile,
      address: profile.currentAddress ?? profile.address,
      isProfileComplete: values.phoneNumber,
      needsInterests: profile.interestsPromptedAt === null,
      missingFields: REQUIRED_PROFILE_FIELDS.filter((field) => !values[field]),
    };
  }

  async updateMyAvatar(file: Express.Multer.File, session: UserSession) {
    if (!file) throw new BadRequestException('No file uploaded');

    const result = await this.storage.uploadPublic(file, 'avatars');

    const [updated] = await this.database
      .update(schema.user)
      .set({ image: result.url })
      .where(eq(schema.user.id, session.user.id))
      .returning(MY_PROFILE_FIELDS);

    if (!updated) throw new NotFoundException();
    return updated;
  }

  async getMyPreferences(session: UserSession) {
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
      .where(eq(schema.studentCategoryPreferences.studentId, session.user.id));
  }

  async setMyPreferences(dto: SetStudentPreferencesDto, session: UserSession) {
    const categoryIds = [...new Set(dto.categoryIds)];

    const existing = await this.database
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(inArray(schema.categories.id, categoryIds));

    if (existing.length !== categoryIds.length) {
      throw new NotFoundException('One or more categories not found');
    }

    await this.database.transaction(async (tx) => {
      await tx
        .delete(schema.studentCategoryPreferences)
        .where(
          eq(schema.studentCategoryPreferences.studentId, session.user.id),
        );

      await tx.insert(schema.studentCategoryPreferences).values(
        categoryIds.map((categoryId) => ({
          studentId: session.user.id,
          categoryId,
        })),
      );
      await tx
        .update(schema.user)
        .set({ interestsPromptedAt: new Date() })
        .where(eq(schema.user.id, session.user.id));
    });

    return this.getMyPreferences(session);
  }

  async skipPreferences(session: UserSession) {
    await this.database
      .update(schema.user)
      .set({ interestsPromptedAt: new Date() })
      .where(
        and(
          eq(schema.user.id, session.user.id),
          isNull(schema.user.interestsPromptedAt),
        ),
      );
    return { needsInterests: false };
  }

  private resolveStudentOrderBy(
    sortBy?: 'name' | 'email' | 'createdAt',
    sortOrder?: 'asc' | 'desc',
  ): SQL {
    const column =
      sortBy === 'name'
        ? schema.user.name
        : sortBy === 'email'
          ? schema.user.email
          : schema.user.createdAt;
    return sortOrder === 'asc' ? asc(column) : desc(column);
  }

  private buildStudentSearchCondition(search?: string): SQL | undefined {
    if (!search) return undefined;
    const pattern = `%${search}%`;
    return sql`(${schema.user.name} ILIKE ${pattern} OR ${schema.user.email} ILIKE ${pattern})`;
  }

  private isNotInstructorCondition(): SQL {
    return or(
      isNull(schema.user.accountType),
      ne(schema.user.accountType, 'instructor'),
    )!;
  }

  private nonStudentUserIdsSubquery() {
    return this.database
      .select({ userId: schema.member.userId })
      .from(schema.member)
      .innerJoin(
        schema.organization,
        eq(schema.member.organizationId, schema.organization.id),
      )
      .where(eq(schema.organization.slug, PLATFORM_ORG_SLUG));
  }

  async findAllForAdmin(params: AdminStudentsQueryParams) {
    const { search, sortBy, sortOrder, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;

    const conditions: SQL[] = [
      this.isNotInstructorCondition(),
      notInArray(schema.user.id, this.nonStudentUserIdsSubquery()),
    ];
    if (params.scopedStudentIds) {
      conditions.push(inArray(schema.user.id, params.scopedStudentIds));
    }
    const searchCondition = this.buildStudentSearchCondition(search);
    if (searchCondition) conditions.push(searchCondition);

    const rows = await this.database
      .select(STUDENT_FIELDS)
      .from(schema.user)
      .where(and(...conditions))
      .orderBy(this.resolveStudentOrderBy(sortBy, sortOrder))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findAllForInstructor(session: UserSession, params: StudentsQueryDto) {
    const { search, sortBy, sortOrder, page = 1, limit = 10 } = params;

    const offset = (page - 1) * limit;
    const instructorId = this.instructorContext.resolveInstructorId(session);

    const conditions: SQL[] = [
      eq(schema.courses.teacherId, instructorId),
      ne(schema.enrollments.accessType, 'free'),
    ];
    const searchCondition = this.buildStudentSearchCondition(search);
    if (searchCondition) conditions.push(searchCondition);

    const rows = await this.database
      .selectDistinct(STUDENT_FIELDS)
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(and(...conditions))
      .orderBy(this.resolveStudentOrderBy(sortBy, sortOrder))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async findByCourseForAdmin(courseId: number, params: CourseStudentsParams) {
    return this.queryCourseStudents(courseId, [], params);
  }

  async findByCourseForInstructor(
    courseId: number,
    session: UserSession,
    params: CourseStudentsParams,
  ) {
    const instructorId = this.instructorContext.resolveInstructorId(session);

    return this.queryCourseStudents(
      courseId,
      [eq(schema.courses.teacherId, instructorId)],
      params,
    );
  }

  private async queryCourseStudents(
    courseId: number,
    scopeConditions: SQL[],
    params: CourseStudentsParams,
  ) {
    const { page = 1, limit = 10, search, sectionId } = params;
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [
      ...scopeConditions,
      eq(schema.enrollments.courseId, courseId),
    ];

    if (sectionId) {
      const audienceIds =
        await this.studentCourseAccess.getSectionAudienceStudentIds(
          sectionId,
          courseId,
        );
      if (audienceIds.length === 0) return paginate([], limit, page);
      conditions.push(inArray(schema.enrollments.studentId, audienceIds));
    } else {
      conditions.push(ne(schema.enrollments.accessType, 'free'));
    }

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        sql`(${schema.user.name} ILIKE ${pattern} OR ${schema.user.email} ILIKE ${pattern})`,
      );
    }

    const rows = await this.database
      .selectDistinct(STUDENT_FIELDS_WITH_CRN)
      .from(schema.enrollments)
      .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
      .innerJoin(
        schema.courses,
        eq(schema.enrollments.courseId, schema.courses.id),
      )
      .where(and(...conditions))
      .orderBy(desc(schema.user.createdAt))
      .limit(limit + 1)
      .offset(offset);

    return paginate(rows, limit, page);
  }

  async getStudentDetail(studentId: string, session: UserSession) {
    const teacherId = this.resolveTeacherScope(session);
    const student = await this.ensureStudentInScope(studentId, teacherId);

    const courseScope: SQL | undefined = teacherId
      ? eq(schema.courses.teacherId, teacherId)
      : undefined;

    const [enrollmentStats, progressStats, reviewStats, courseRows] =
      await Promise.all([
        this.database
          .select({
            total: count(),
            active: sql<string>`COUNT(*) FILTER (WHERE ${schema.enrollments.status} = 'active')`,
            completed: sql<string>`COUNT(*) FILTER (WHERE ${schema.enrollments.status} = 'completed')`,
            cancelled: sql<string>`COUNT(*) FILTER (WHERE ${schema.enrollments.status} IN ('cancelled', 'refunded'))`,
            totalSpent: sql<string>`COALESCE(SUM(${schema.enrollments.pricePaid}::numeric), 0)`,
          })
          .from(schema.enrollments)
          .innerJoin(
            schema.courses,
            eq(schema.enrollments.courseId, schema.courses.id),
          )
          .where(
            and(
              eq(schema.enrollments.studentId, studentId),
              ne(schema.enrollments.accessType, 'free'),
              courseScope,
            ),
          ),

        this.database
          .select({
            lessonsCompleted: sql<string>`COUNT(*) FILTER (WHERE ${schema.lessonProgress.isCompleted})`,
            totalWatchedSeconds: sql<string>`COALESCE(SUM(${schema.lessonProgress.watchedSeconds}), 0)`,
            lastActiveAt: sql<
              string | null
            >`MAX(${schema.lessonProgress.lastWatchedAt})`,
          })
          .from(schema.lessonProgress)
          .innerJoin(
            schema.lessons,
            eq(schema.lessonProgress.lessonId, schema.lessons.id),
          )
          .innerJoin(
            schema.sections,
            eq(schema.lessons.sectionId, schema.sections.id),
          )
          .innerJoin(
            schema.courses,
            eq(schema.sections.courseId, schema.courses.id),
          )
          .where(
            and(eq(schema.lessonProgress.studentId, studentId), courseScope),
          ),

        this.database
          .select({
            reviewsGiven: count(),
            averageRating: sql<
              string | null
            >`ROUND(AVG(${schema.reviews.rating}), 2)`,
          })
          .from(schema.reviews)
          .innerJoin(
            schema.courses,
            eq(schema.reviews.courseId, schema.courses.id),
          )
          .where(and(eq(schema.reviews.studentId, studentId), courseScope)),

        this.database
          .select({
            courseId: schema.courses.id,
            courseTitle: schema.courses.title,
            status: schema.enrollments.status,
            enrolledAt: schema.enrollments.enrolledAt,
            completedAt: schema.enrollments.completedAt,
            pricePaid: schema.enrollments.pricePaid,
            crn: schema.enrollments.crn,
          })
          .from(schema.enrollments)
          .innerJoin(
            schema.courses,
            eq(schema.enrollments.courseId, schema.courses.id),
          )
          .where(and(eq(schema.enrollments.studentId, studentId), courseScope))
          .orderBy(desc(schema.enrollments.enrolledAt)),
      ]);

    const courses = await this.buildCourseProgress(studentId, courseRows);

    return {
      student,
      analytics: {
        totalEnrollments: enrollmentStats[0]?.total ?? 0,
        activeEnrollments: Number(enrollmentStats[0]?.active ?? 0),
        completedEnrollments: Number(enrollmentStats[0]?.completed ?? 0),
        cancelledEnrollments: Number(enrollmentStats[0]?.cancelled ?? 0),
        totalSpent: enrollmentStats[0]?.totalSpent ?? '0',
        lessonsCompleted: Number(progressStats[0]?.lessonsCompleted ?? 0),
        totalWatchedSeconds: Number(progressStats[0]?.totalWatchedSeconds ?? 0),
        reviewsGiven: reviewStats[0]?.reviewsGiven ?? 0,
        averageRatingGiven: reviewStats[0]?.averageRating
          ? Number(reviewStats[0].averageRating)
          : null,
        lastActiveAt: progressStats[0]?.lastActiveAt ?? null,
      },
      courses,
    };
  }

  async getStudentPerformanceReport(
    studentId: string,
    courseId: number,
    session: UserSession,
  ) {
    const teacherId = this.resolveTeacherScope(session);
    await this.ensureStudentInScope(studentId, teacherId);

    const [assignmentStats, performanceRows, attendanceSummary, progressStats] =
      await Promise.all([
        this.database
          .select({
            totalAssignments: count(schema.assignments.id),
            submitted: sql<string>`COUNT(${schema.assignmentSubmissions.id})`,
            avgScore: sql<
              string | null
            >`AVG(${schema.assignmentSubmissions.score})`,
          })
          .from(schema.assignments)
          .leftJoin(
            schema.assignmentSubmissions,
            and(
              eq(
                schema.assignmentSubmissions.assignmentId,
                schema.assignments.id,
              ),
              eq(schema.assignmentSubmissions.studentId, studentId),
            ),
          )
          .where(eq(schema.assignments.courseId, courseId)),

        this.database
          .select({
            category: schema.performanceRecords.category,
            avgScore: sql<
              string | null
            >`AVG(${schema.performanceRecords.score})`,
            count: count(),
          })
          .from(schema.performanceRecords)
          .where(
            and(
              eq(schema.performanceRecords.studentId, studentId),
              eq(schema.performanceRecords.courseId, courseId),
            ),
          )
          .groupBy(schema.performanceRecords.category),

        this.attendanceService.getStudentAttendanceSummary(
          courseId,
          studentId,
          session,
        ),

        this.database
          .select({
            total: count(schema.lessons.id),
            completed: sql<string>`COUNT(*) FILTER (WHERE ${schema.lessonProgress.isCompleted})`,
          })
          .from(schema.lessons)
          .innerJoin(
            schema.sections,
            eq(schema.lessons.sectionId, schema.sections.id),
          )
          .leftJoin(
            schema.lessonProgress,
            and(
              eq(schema.lessonProgress.lessonId, schema.lessons.id),
              eq(schema.lessonProgress.studentId, studentId),
            ),
          )
          .where(eq(schema.sections.courseId, courseId)),
      ]);

    const totalAssignments = assignmentStats[0]?.totalAssignments ?? 0;
    const submitted = Number(assignmentStats[0]?.submitted ?? 0);
    const averageScore = assignmentStats[0]?.avgScore
      ? Number(assignmentStats[0].avgScore)
      : null;

    const totalLessons = progressStats[0]?.total ?? 0;
    const lessonsCompleted = Number(progressStats[0]?.completed ?? 0);

    return {
      assignments: {
        total: totalAssignments,
        submitted,
        completionPercent:
          totalAssignments > 0
            ? Math.round((submitted / totalAssignments) * 100)
            : 0,
        averageScore,
      },
      performance: performanceRows.map((r) => ({
        category: r.category,
        averageScore: r.avgScore ? Number(r.avgScore) : null,
        count: r.count,
      })),
      attendance: attendanceSummary,
      overallProgress: {
        totalLessons,
        lessonsCompleted,
        progressPercent:
          totalLessons > 0
            ? Math.round((lessonsCompleted / totalLessons) * 100)
            : 0,
      },
    };
  }

  async getStudentAssignmentSubmissions(
    studentId: string,
    courseId: number,
    session: UserSession,
  ) {
    const teacherId = this.resolveTeacherScope(session);
    await this.ensureStudentInScope(studentId, teacherId);

    return this.assignmentSubmissions.listForUser(studentId, courseId);
  }

  async getStudentActivity(
    studentId: string,
    session: UserSession,
    params: PaginationQueryDto,
  ) {
    const teacherId = this.resolveTeacherScope(session);
    await this.ensureStudentInScope(studentId, teacherId);

    const limit = params.limit ?? 20;
    const courseScope: SQL | undefined = teacherId
      ? eq(schema.courses.teacherId, teacherId)
      : undefined;

    const [enrollmentEvents, progressEvents, reviewEvents, transactionEvents] =
      await Promise.all([
        this.database
          .select({
            courseId: schema.courses.id,
            courseTitle: schema.courses.title,
            status: schema.enrollments.status,
            at: schema.enrollments.enrolledAt,
          })
          .from(schema.enrollments)
          .innerJoin(
            schema.courses,
            eq(schema.enrollments.courseId, schema.courses.id),
          )
          .where(and(eq(schema.enrollments.studentId, studentId), courseScope))
          .orderBy(desc(schema.enrollments.enrolledAt))
          .limit(limit),

        this.database
          .select({
            courseId: schema.courses.id,
            courseTitle: schema.courses.title,
            lessonId: schema.lessons.id,
            lessonTitle: schema.lessons.title,
            isCompleted: schema.lessonProgress.isCompleted,
            watchedSeconds: schema.lessonProgress.watchedSeconds,
            at: schema.lessonProgress.lastWatchedAt,
          })
          .from(schema.lessonProgress)
          .innerJoin(
            schema.lessons,
            eq(schema.lessonProgress.lessonId, schema.lessons.id),
          )
          .innerJoin(
            schema.sections,
            eq(schema.lessons.sectionId, schema.sections.id),
          )
          .innerJoin(
            schema.courses,
            eq(schema.sections.courseId, schema.courses.id),
          )
          .where(
            and(
              eq(schema.lessonProgress.studentId, studentId),
              isNotNull(schema.lessonProgress.lastWatchedAt),
              courseScope,
            ),
          )
          .orderBy(desc(schema.lessonProgress.lastWatchedAt))
          .limit(limit),

        this.database
          .select({
            courseId: schema.courses.id,
            courseTitle: schema.courses.title,
            rating: schema.reviews.rating,
            comment: schema.reviews.comment,
            at: schema.reviews.createdAt,
          })
          .from(schema.reviews)
          .innerJoin(
            schema.courses,
            eq(schema.reviews.courseId, schema.courses.id),
          )
          .where(and(eq(schema.reviews.studentId, studentId), courseScope))
          .orderBy(desc(schema.reviews.createdAt))
          .limit(limit),

        this.database
          .select({
            courseId: schema.courses.id,
            courseTitle: schema.courses.title,
            amount: schema.transactions.amount,
            status: schema.transactions.status,
            at: schema.transactions.createdAt,
          })
          .from(schema.transactions)
          .innerJoin(
            schema.courses,
            eq(schema.transactions.courseId, schema.courses.id),
          )
          .where(and(eq(schema.transactions.studentId, studentId), courseScope))
          .orderBy(desc(schema.transactions.createdAt))
          .limit(limit),
      ]);

    const activity = [
      ...enrollmentEvents.map((e) => ({
        type: 'enrollment' as const,
        at: e.at,
        courseId: e.courseId,
        courseTitle: e.courseTitle,
        status: e.status,
      })),
      ...progressEvents.map((p) => ({
        type: p.isCompleted ? 'lesson_completed' : 'lesson_watched',
        at: p.at as Date,
        courseId: p.courseId,
        courseTitle: p.courseTitle,
        lessonId: p.lessonId,
        lessonTitle: p.lessonTitle,
        watchedSeconds: p.watchedSeconds,
      })),
      ...reviewEvents.map((r) => ({
        type: 'review' as const,
        at: r.at,
        courseId: r.courseId,
        courseTitle: r.courseTitle,
        rating: r.rating,
        comment: r.comment,
      })),
      ...transactionEvents.map((t) => ({
        type: 'transaction' as const,
        at: t.at,
        courseId: t.courseId,
        courseTitle: t.courseTitle,
        amount: t.amount,
        status: t.status,
      })),
    ]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, limit);

    return { data: activity };
  }

  private resolveTeacherScope(session: UserSession): string | null {
    if (this.authorizationService.isAdmin(session)) return null;
    return this.instructorContext.resolveInstructorId(session);
  }

  private async ensureStudentInScope(
    studentId: string,
    teacherId: string | null,
  ) {
    const [student] = await this.database
      .select(STUDENT_FIELDS)
      .from(schema.user)
      .where(
        and(
          eq(schema.user.id, studentId),
          this.isNotInstructorCondition(),
          notInArray(schema.user.id, this.nonStudentUserIdsSubquery()),
        ),
      )
      .limit(1);

    if (!student) throw new NotFoundException('Student not found');

    if (teacherId) {
      const [enrolled] = await this.database
        .select({ id: schema.enrollments.id })
        .from(schema.enrollments)
        .innerJoin(
          schema.courses,
          eq(schema.enrollments.courseId, schema.courses.id),
        )
        .where(
          and(
            eq(schema.enrollments.studentId, studentId),
            eq(schema.courses.teacherId, teacherId),
            ne(schema.enrollments.accessType, 'free'),
          ),
        )
        .limit(1);

      if (!enrolled) throw new NotFoundException('Student not found');
    }

    return student;
  }

  private async buildCourseProgress(
    studentId: string,
    courseRows: Array<{
      courseId: number;
      courseTitle: string;
      status: string;
      enrolledAt: Date;
      completedAt: Date | null;
      pricePaid: string | null;
      crn: number;
    }>,
  ) {
    if (courseRows.length === 0) return [];
    const courseIds = courseRows.map((c) => c.courseId);

    const [totals, completed] = await Promise.all([
      this.database
        .select({ courseId: schema.sections.courseId, total: count() })
        .from(schema.lessons)
        .innerJoin(
          schema.sections,
          eq(schema.lessons.sectionId, schema.sections.id),
        )
        .where(inArray(schema.sections.courseId, courseIds))
        .groupBy(schema.sections.courseId),
      this.database
        .select({
          courseId: schema.sections.courseId,
          done: sql<string>`COUNT(*) FILTER (WHERE ${schema.lessonProgress.isCompleted})`,
        })
        .from(schema.lessonProgress)
        .innerJoin(
          schema.lessons,
          eq(schema.lessonProgress.lessonId, schema.lessons.id),
        )
        .innerJoin(
          schema.sections,
          eq(schema.lessons.sectionId, schema.sections.id),
        )
        .where(
          and(
            eq(schema.lessonProgress.studentId, studentId),
            inArray(schema.sections.courseId, courseIds),
          ),
        )
        .groupBy(schema.sections.courseId),
    ]);

    const totalByCourse = new Map(totals.map((t) => [t.courseId, t.total]));
    const doneByCourse = new Map(
      completed.map((c) => [c.courseId, Number(c.done)]),
    );

    return courseRows.map((c) => {
      const totalLessons = totalByCourse.get(c.courseId) ?? 0;
      const lessonsCompleted = doneByCourse.get(c.courseId) ?? 0;
      const progressPercent =
        totalLessons > 0
          ? Math.round((lessonsCompleted / totalLessons) * 100)
          : 0;
      return {
        courseId: c.courseId,
        courseTitle: c.courseTitle,
        status: c.status,
        enrolledAt: c.enrolledAt,
        completedAt: c.completedAt,
        pricePaid: c.pricePaid,
        crn: c.crn,
        lessonsCompleted,
        totalLessons,
        progressPercent,
      };
    });
  }
}
