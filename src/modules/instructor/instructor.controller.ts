import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { InstructorOnboardingService } from '@modules/users/instructor-profiles/instructor-onboarding.service';
import { InstructorDashboardService } from '@modules/users/instructor-analytics/instructor-dashboard.service';
import { InstructorDocumentsService } from '@modules/users/instructor-documents/instructor-documents.service';
import { CreateProfileDto } from '@modules/users/instructor-profiles/dto/create-profile.dto';
import { UpdateProfileDto } from '@modules/users/instructor-profiles/dto/update-profile.dto';
import { CoursesQueryDto } from '@modules/courses/dto/courses-query.dto';
import { EnrollmentsQueryDto } from '@modules/commerce/enrollments/dto/enrollments-query.dto';
import { RevenueQueryDto } from '@dto/revenue-query.dto';
import { SearchQueryDto } from '@dto/pagination.dto';
import { TransactionsQueryDto } from '@modules/commerce/transactions/dto/transactions-query.dto';
import { TransactionsService } from '@modules/commerce/transactions/transactions.service';
import { CoursesService } from '@modules/courses/courses.service';
import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { StudentsService } from '@modules/users/students/students.service';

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
  ) {}

  @Get('instructor/dashboard/overview')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getOverview(@Session() session: UserSession) {
    return this.dashboardService.getOverview(session);
  }

  @Get('instructor/dashboard/courses')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getCourses(@Session() session: UserSession, @Query() query: CoursesQueryDto) {
    return this.coursesService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/students')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getStudents(@Session() session: UserSession, @Query() query: SearchQueryDto) {
    return this.studentsService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/enrollments')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getEnrollments(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    return this.enrollmentsService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/transactions')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  getTransactions(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    return this.transactionsService.findAllForInstructor(session, query);
  }

  @Get('instructor/dashboard/revenue')
  @MemberHasPermission({ permissions: { transactions: ['read'] } })
  getRevenue(@Session() session: UserSession, @Query() query: RevenueQueryDto) {
    return this.dashboardService.getRevenue(session, query);
  }

  @Get('instructor/dashboard/enrollment-trend')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getEnrollmentTrend(
    @Session() session: UserSession,
    @Query() query: RevenueQueryDto,
  ) {
    return this.dashboardService.getEnrollmentTrend(session, query);
  }

  @Get('instructor/dashboard/documents')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getDocuments(@Session() session: UserSession) {
    return this.dashboardService.getDocuments(session);
  }

  @Post('instructor/onboarding/profile')
  @UseInterceptors(FilesInterceptor('documents', 10))
  createProfile(
    @Body() dto: CreateProfileDto,
    @UploadedFiles() documents: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.onboardingService.createProfile(session, dto, documents);
  }

  @Get('instructor/onboarding/profile')
  getProfile(@Session() session: UserSession) {
    return this.onboardingService.getProfile(session);
  }

  @Patch('instructor/onboarding/profile')
  @UseInterceptors(FilesInterceptor('documents', 10))
  updateProfile(
    @Body() dto: UpdateProfileDto,
    @UploadedFiles() documents: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.onboardingService.updateProfile(session, dto, documents);
  }
}
