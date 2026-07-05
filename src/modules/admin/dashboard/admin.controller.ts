import { Controller, Get, Query } from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { AdminService } from '../../platform/admin-analytics/admin.service';
import { CoursesQueryDto } from '../../courses/dto/courses-query.dto';
import { EnrollmentsQueryDto } from '../../commerce/enrollments/dto/enrollments-query.dto';
import { RevenueQueryDto } from '../../../common/dto/revenue-query.dto';
import { SearchQueryDto } from '../../../common/dto/pagination.dto';
import { TransactionsQueryDto } from '../../commerce/transactions/dto/transactions-query.dto';
import { TransactionsService } from '../../commerce/transactions/transactions.service';
import { CoursesService } from '../../courses/courses.service';
import { EnrollmentsService } from '../../commerce/enrollments/enrollments.service';
import { StudentsService } from '../../users/students/students.service';

@Controller('admin/dashboard')
@MemberHasPermission({ permissions: { organization: ['read'] } })
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly transactionsService: TransactionsService,
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
  ) {}

  @Get('overview')
  async getOverview() {
    return this.adminService.getOverview();
  }

  @Get('courses')
  async getCourses(@Query() query: CoursesQueryDto) {
    return this.coursesService.findAllForAdmin(query);
  }

  @Get('students')
  getStudents(@Query() query: SearchQueryDto) {
    return this.studentsService.findAllForAdmin(query);
  }

  @Get('enrollments')
  getEnrollments(@Query() query: EnrollmentsQueryDto) {
    return this.enrollmentsService.findAllForAdmin(query);
  }

  @Get('transactions')
  getTransactions(@Query() query: TransactionsQueryDto) {
    return this.transactionsService.findAllForAdmin({
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('revenue')
  async getRevenue(@Query() query: RevenueQueryDto) {
    return this.adminService.getRevenue({
      range: query.range,
      from: query.from,
      to: query.to,
    });
  }
}
