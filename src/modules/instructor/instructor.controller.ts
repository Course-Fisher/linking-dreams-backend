import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseIntPipe,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { InstructorOnboardingService } from './instructor-onboarding.service';
import { InstructorDashboardService } from './instructor-dashboard.service';
import { InstructorDocumentsService } from './documents/documents.service';
import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ReviewProfileDto } from './dto/review-profile.dto';
import { ProfilesQueryDto } from './dto/profiles-query.dto';
import { CoursesQueryDto } from '../admin/dto/courses-query.dto';
import { EnrollmentsQueryDto } from '../admin/dto/enrollments-query.dto';
import { RevenueQueryDto } from '../admin/dto/revenue-query.dto';
import { SearchQueryDto } from '../../common/dto/pagination.dto';
import { TransactionsQueryDto } from '../content/transactions/dto/transactions-query.dto';
import { VerifyTransactionDto } from '../content/transactions/dto/verify-transaction.dto';
import { TransactionsService } from '../content/transactions/transactions.service';
import { CoursesService } from '../content/courses/courses.service';
import { EnrollmentsService } from '../content/enrollments/enrollments.service';
import { StudentsService } from '../content/students/students.service';

@Controller('')
export class InstructorController {
  constructor(
    private readonly onboardingService: InstructorOnboardingService,
    private readonly dashboardService: InstructorDashboardService,
    private readonly transactionsService: TransactionsService,
    private readonly coursesService: CoursesService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly documentsService: InstructorDocumentsService,
  ) { }

  @Get('instructor/dashboard/overview')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async getOverview(@Session() session: UserSession) {
    return this.dashboardService.getOverview(session);
  }

  @Get('instructor/dashboard/courses')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async getCourses(
    @Session() session: UserSession,
    @Query() query: CoursesQueryDto,
  ) {
    return this.coursesService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/students')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  async getStudents(
    @Session() session: UserSession,
    @Query() query: SearchQueryDto,
  ) {
    return this.studentsService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/enrollments')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  async getEnrollments(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    return this.enrollmentsService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/transactions')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async getTransactions(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/revenue')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  async getRevenue(
    @Session() session: UserSession,
    @Query() query: RevenueQueryDto,
  ) {
    return this.dashboardService.getRevenue(session, query);
  }

  @Get('instructor/dashboard/enrollment-trend')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async getEnrollmentTrend(
    @Session() session: UserSession,
    @Query() query: RevenueQueryDto,
  ) {
    return this.dashboardService.getEnrollmentTrend(session, query);
  }

  @Get('instructor/dashboard/documents')
  async getDocuments(@Session() session: UserSession) {
    return this.dashboardService.getDocuments(session);
  }

  @Patch('instructor/transactions/:id/verify')
  @MemberHasPermission({ permissions: { transactions: ['update'] } })
  async verifyTransaction(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.verify(id, dto, session);
  }

  @Post('instructor/onboarding/profile')
  @Roles(['user', 'instructor'])
  @UseInterceptors(FilesInterceptor('documents', 10))
  async createProfile(
    @Body() dto: CreateProfileDto,
    @UploadedFiles() documents: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.onboardingService.createProfile(session, dto, documents);
  }

  @Get('instructor/onboarding/profile')
  @Roles(['user', 'instructor'])
  async getProfile(@Session() session: UserSession) {
    return this.onboardingService.getProfile(session);
  }

  @Patch('instructor/onboarding/profile')
  @Roles(['user', 'instructor'])
  @UseInterceptors(FilesInterceptor('documents', 10))
  async updateProfile(
    @Body() dto: UpdateProfileDto,
    @UploadedFiles() documents: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.onboardingService.updateProfile(session, dto, documents);
  }

  @Get('admin/instructor/onboarding/profiles')
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  @Roles(['admin'])
  async getProfilesForAdmin(@Query() query: ProfilesQueryDto) {
    return this.onboardingService.getProfilesForAdmin(query);
  }

  @Get('admin/instructor/onboarding/profiles/:id')
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  @Roles(['admin'])
  async getProfileById(@Param('id', ParseIntPipe) id: number) {
    return this.onboardingService.getProfileById(id);
  }

  @Patch('admin/instructor/onboarding/profiles/:id/review')
  @MemberHasPermission({ permissions: { instructors: ['update'] } })
  @Roles(['admin'])
  async reviewProfile(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewProfileDto,
  ) {
    return this.onboardingService.reviewProfile(id, dto);
  }
}
