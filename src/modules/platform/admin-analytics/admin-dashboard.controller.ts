import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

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
import { RevenueQueryDto } from '@dto/revenue-query.dto';
import { StudentsQueryDto } from '@modules/users/students/dto/students-query.dto';
import { AdminService } from './admin.service';

@ApiExcludeController()
@Controller('admin/dashboard')
@MemberHasPermission({ permissions: { organization: ['read'] } })
export class AdminDashboardController {
  constructor(
    private readonly adminService: AdminService,
    private readonly transactionsService: TransactionsService,
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly memberScope: MemberScopeService,
    private readonly reviewsService: ReviewsService,
  ) {}

  @Get('overview')
  getOverview(@Session() session: UserSession) {
    return this.adminService.getOverview(session);
  }

  @Get('courses')
  async getCourses(
    @Session() session: UserSession,
    @Query() query: CoursesQueryDto,
  ) {
    return this.coursesService.findAllForAdmin({
      ...query,
      scopeCondition: await this.memberScope.courseCondition(session),
    });
  }

  @Get('courses/:id')
  async getCourse(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    await this.memberScope.assertCoursesInScope(session, [id]);
    return this.coursesService.findOneForAdmin(id);
  }

  @Get('courses/:id/reviews')
  async getCourseReviews(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ReviewsQueryDto,
    @Session() session: UserSession,
  ) {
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
    return this.studentsService.findAllForAdmin({
      ...query,
      scopedStudentIds: this.memberScope.studentIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }

  @Get('enrollments')
  async getEnrollments(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    return this.enrollmentsService.findAllForAdmin({
      ...query,
      scopedCourseIds: this.memberScope.courseIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }

  @Get('transactions')
  async getTransactions(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForAdmin({
      ...query,
      page: query.page ?? 1,
      scopedCourseIds: this.memberScope.courseIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }

  @Get('revenue')
  getRevenue(@Session() session: UserSession, @Query() query: RevenueQueryDto) {
    return this.adminService.getRevenue(session, {
      range: query.range,
      from: query.from,
      to: query.to,
    });
  }
}
