import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  ParseIntPipe,
  Query,
  ForbiddenException,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { AdminService } from './admin.service';
import { AuthorizationService } from '../content/common/authorization.service';
import { CoursesQueryDto } from './dto/courses-query.dto';
import { EnrollmentsQueryDto } from './dto/enrollments-query.dto';
import { RevenueQueryDto } from './dto/revenue-query.dto';
import { SearchQueryDto } from '../../common/dto/pagination.dto';
import { TransactionsQueryDto } from '../content/transactions/dto/transactions-query.dto';
import { VerifyTransactionDto } from '../content/transactions/dto/verify-transaction.dto';
import { TransactionsService } from '../content/transactions/transactions.service';
import { CoursesService } from '../content/courses/courses.service';
import { EnrollmentsService } from '../content/enrollments/enrollments.service';
import { StudentsService } from '../content/students/students.service';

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

@Controller('admin/transactions')
export class AdminTransactionController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async findAll(
    @Query() query: TransactionsQueryDto,
    @Session() session: UserSession,
  ) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException();
    }
    return this.transactionsService.findAllForAdmin({
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException();
    }
    return this.transactionsService.findOneForAdmin(id);
  }

  @Patch(':id/verify')
  @MemberHasPermission({ permissions: { transactions: ['update'] } })
  async verify(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyTransactionDto,
    @Session() session: UserSession,
  ) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException();
    }
    return this.transactionsService.verify(id, dto, session);
  }
}
