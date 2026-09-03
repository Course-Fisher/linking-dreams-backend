import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { PermissionGuard } from '@shared/permission.guard';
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
import { InstructorClassesQueryDto } from '@modules/users/instructor-analytics/dto/instructor-classes-query.dto';
import { RevenueQueryDto } from '@dto/revenue-query.dto';
import { StudentsQueryDto } from '@modules/users/students/dto/students-query.dto';

@ApiExcludeController()
@Controller('instructor/dashboard')
@UseGuards(PermissionGuard)
@RequirePermission({ dashboard: ['read'] })
export class InstructorDashboardController {
  constructor(
    private readonly instructorDashboardService: InstructorDashboardService,
    private readonly transactionsService: TransactionsService,
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly memberScope: MemberScopeService,
    private readonly reviewsService: ReviewsService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @Get('overview')
  getOverview(@Session() session: UserSession) {
    return this.instructorDashboardService.getOverview(session);
  }

  @Get('courses')
  getCourses(@Session() session: UserSession, @Query() query: CoursesQueryDto) {
    return this.coursesService.findAllForInstructor(session, query);
  }

  @Get('courses/:id')
  getCourse(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.findOneForInstructor(id, session);
  }

  @Get('courses/:id/reviews')
  async getCourseReviews(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ReviewsQueryDto,
    @Session() session: UserSession,
  ) {
    const owns = await this.courseOwnership.validateCourseOwnership(
      id,
      session,
    );
    if (!owns) throw new ForbiddenException('errors.forbidden');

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
  getStudents(
    @Session() session: UserSession,
    @Query() query: StudentsQueryDto,
  ) {
    return this.studentsService.findAllForInstructor(session, query);
  }

  @Get('enrollments')
  getEnrollments(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    return this.enrollmentsService.findAllForInstructor(session, query);
  }

  @Get('transactions')
  getTransactions(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForInstructor(session, {
      ...query,
      page: query.page ?? 1,
    });
  }

  @Get('revenue')
  getRevenue(@Session() session: UserSession, @Query() query: RevenueQueryDto) {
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

  @Get('home')
  getHome(@Session() session: UserSession) {
    return this.instructorDashboardService.getHome(session);
  }

  @Get('teaching-today')
  getTeachingToday(@Session() session: UserSession) {
    return this.instructorDashboardService.getTeachingToday(session);
  }

  @Get('action-items')
  getActionItems(@Session() session: UserSession) {
    return this.instructorDashboardService.getActionItems(session);
  }

  @Get('classes')
  getClasses(
    @Session() session: UserSession,
    @Query() query: InstructorClassesQueryDto,
  ) {
    return this.instructorDashboardService.getClasses(session, query);
  }
}
