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
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { InstructorOnboardingService } from '../content/instructor-profiles/instructor-onboarding.service';
import { SplitNegotiationService } from '../content/instructor-profiles/split-negotiation.service';
import { InstructorDashboardService } from '../content/instructor-analytics/instructor-dashboard.service';
import { InstructorDocumentsService } from '../content/documents/documents.service';
import { CreateProfileDto } from '../content/instructor-profiles/dto/create-profile.dto';
import { UpdateProfileDto } from '../content/instructor-profiles/dto/update-profile.dto';
import { ProposeSplitDto } from '../content/instructor-profiles/dto/propose-split.dto';
import { RespondSplitDto } from '../content/instructor-profiles/dto/respond-split.dto';
import { CoursesQueryDto } from '../content/courses/dto/courses-query.dto';
import { EnrollmentsQueryDto } from '../content/enrollments/dto/enrollments-query.dto';
import { RevenueQueryDto } from '../../common/dto/revenue-query.dto';
import { SearchQueryDto } from '../../common/dto/pagination.dto';
import { TransactionsQueryDto } from '../content/transactions/dto/transactions-query.dto';
import { TransactionsService } from '../content/transactions/transactions.service';
import { CoursesService } from '../content/courses/courses.service';
import { EnrollmentsService } from '../content/enrollments/enrollments.service';
import { StudentsService } from '../content/students/students.service';

@Controller('')
export class InstructorController {
  constructor(
    private readonly onboardingService: InstructorOnboardingService,
    private readonly splitNegotiationService: SplitNegotiationService,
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

  @Get('instructor/onboarding/split-offers')
  async getSplitOffers(@Session() session: UserSession) {
    const profileId = await this.splitNegotiationService.getProfileIdForUser(
      session.user.id,
    );
    return this.splitNegotiationService.getThread(profileId);
  }

  @Post('instructor/onboarding/split-offers')
  async proposeSplitOffer(
    @Body() dto: ProposeSplitDto,
    @Session() session: UserSession,
  ) {
    const profileId = await this.splitNegotiationService.getProfileIdForUser(
      session.user.id,
    );
    return this.splitNegotiationService.proposeOrCounter(
      profileId,
      'instructor',
      dto.percentage,
      session.user.id,
    );
  }

  @Patch('instructor/onboarding/split-offers/:offerId')
  async respondSplitOffer(
    @Param('offerId', ParseIntPipe) offerId: number,
    @Body() dto: RespondSplitDto,
    @Session() session: UserSession,
  ) {
    await this.splitNegotiationService.assertOwnsOffer(
      offerId,
      session.user.id,
    );
    return this.splitNegotiationService.respond(
      offerId,
      dto.action,
      session.user.id,
    );
  }
}
