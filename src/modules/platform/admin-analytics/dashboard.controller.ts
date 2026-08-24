import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { CoursesQueryDto } from '@modules/courses/dto/courses-query.dto';
import { CoursesService } from '@modules/courses/courses.service';
import { ReviewsQueryDto } from '@modules/courses/reviews/dto/reviews-query.dto';
import { ReviewsService } from '@modules/courses/reviews/reviews.service';
import { EnrollmentsQueryDto } from '@modules/commerce/enrollments/dto/enrollments-query.dto';
import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { TransactionsQueryDto } from '@modules/commerce/transactions/dto/transactions-query.dto';
import { TransactionsService } from '@modules/commerce/transactions/transactions.service';
import { StudentsService } from '@modules/users/students/students.service';
import { InstructorDashboardService } from '@modules/users/instructor-analytics/instructor-dashboard.service';
import { RevenueQueryDto } from '@dto/revenue-query.dto';
import { StudentsQueryDto } from '@modules/users/students/dto/students-query.dto';
import { AdminService } from './admin.service';

@ApiExcludeController()
@Controller('dashboard')
@MemberHasPermission({ permissions: { organization: ['read'] } })
export class DashboardController {
  constructor(
    private readonly adminService: AdminService,
    private readonly instructorDashboardService: InstructorDashboardService,
    private readonly transactionsService: TransactionsService,
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly authorizationService: AuthorizationService,
    private readonly memberScope: MemberScopeService,
    private readonly reviewsService: ReviewsService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @Get('overview')
  getOverview(@Session() session: UserSession) {
    if (this.authorizationService.isAdmin(session)) {
      return this.adminService.getOverview(session);
    }
    return this.instructorDashboardService.getOverview(session);
  }

  @Get('courses')
  async getCourses(
    @Session() session: UserSession,
    @Query() query: CoursesQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.coursesService.findAllForAdmin({
        ...query,
        scopeCondition: await this.memberScope.courseCondition(session),
      });
    }
    return this.coursesService.findAllForInstructor(session, query);
  }

  @Get('courses/:id')
  async getCourse(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      await this.memberScope.assertCoursesInScope(session, [id]);
      return this.coursesService.findOneForAdmin(id);
    }
    return this.coursesService.findOneForInstructor(id, session);
  }

  @Get('courses/:id/reviews')
  async getCourseReviews(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ReviewsQueryDto,
    @Session() session: UserSession,
  ) {
    const isStaff =
      this.authorizationService.isAdmin(session) ||
      (await this.courseOwnership.validateCourseOwnership(id, session));
    if (!isStaff) throw new ForbiddenException('errors.forbidden');

    await this.memberScope.assertCoursesInScope(session, [id]);
    return this.reviewsService.findAllByCourseForStaff(id, {
      studentId: query.studentId ? String(query.studentId) : undefined,
      rating: query.rating,
      isPublished: query.isPublished,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('students')
  async getStudents(
    @Session() session: UserSession,
    @Query() query: StudentsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.studentsService.findAllForAdmin({
        ...query,
        scopedStudentIds: this.memberScope.studentIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
    }
    return this.studentsService.findAllForInstructor(session, query);
  }

  @Get('enrollments')
  async getEnrollments(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.enrollmentsService.findAllForAdmin({
        ...query,
        scopedCourseIds: this.memberScope.courseIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
    }
    return this.enrollmentsService.findAllForInstructor(session, query);
  }

  @Get('transactions')
  async getTransactions(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    const params = { ...query, page: query.page ?? 1 };
    if (this.authorizationService.isAdmin(session)) {
      return this.transactionsService.findAllForAdmin({
        ...params,
        scopedCourseIds: this.memberScope.courseIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
    }
    return this.transactionsService.findAllForInstructor(session, params);
  }

  @Get('revenue')
  getRevenue(@Session() session: UserSession, @Query() query: RevenueQueryDto) {
    if (this.authorizationService.isAdmin(session)) {
      return this.adminService.getRevenue(session, {
        range: query.range,
        from: query.from,
        to: query.to,
      });
    }
    return this.instructorDashboardService.getRevenue(session, query);
  }

  @Get('enrollment-trend')
  getEnrollmentTrend(
    @Session() session: UserSession,
    @Query() query: RevenueQueryDto,
  ) {
    return this.instructorDashboardService.getEnrollmentTrend(session, query);
  }

  @Get('documents')
  getDocuments(@Session() session: UserSession) {
    return this.instructorDashboardService.getDocuments(session);
  }
}
