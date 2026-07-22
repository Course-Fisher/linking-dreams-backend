import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequireCourseOwnership } from '@decorators/course-ownership.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { AuthorizationService } from '@shared/authorization.service';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { AttendanceService } from '@modules/learning/attendance/attendance.service';
import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { StudentsService } from '@modules/users/students/students.service';
import { CourseStudentsQueryDto } from '@modules/users/students/dto/course-students-query.dto';
import { WishlistsService } from '@modules/courses/wishlists/wishlists.service';
import { CoursesService } from './courses.service';
import { CourseReviewService } from './course-review/course-review.service';
import { PostFeedbackDto } from './course-review/dto/post-feedback.dto';
import { ProposeSplitDto } from './course-review/dto/propose-split.dto';
import { RespondSplitDto } from './course-review/dto/respond-split.dto';
import { CoursesQueryDto } from './dto/courses-query.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@ApiTags('Courses')
@OptionalAuth()
@Controller('courses')
@UseGuards(CourseOwnershipGuard)
export class CoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly courseReviewService: CourseReviewService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly wishlistsService: WishlistsService,
    private readonly attendanceService: AttendanceService,
    private readonly authorizationService: AuthorizationService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @Get()
  async findAll(
    @Session() session: UserSession | null,
    @Query() query: CoursesQueryDto,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.coursesService.findAllForAdmin({
        search: query.search,
        isPublished: query.isPublished,
        status: query.status,
        page: query.page ?? 1,
        limit: query.limit,
        categoryId: query.categoryId,
        isFeatured: query.isFeatured,
        level: query.level,
        type: query.type,
        sortBy: query.sortBy,
        sortField: query.sortField,
        sortOrder: query.sortOrder,
      });
    }
    return this.coursesService.findAll({
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
      categoryId: query.categoryId,
      teacherId: query.teacherId,
      isFeatured: query.isFeatured,
      level: query.level,
      type: query.type,
      sortBy: query.sortBy,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      minRating: query.minRating,
    });
  }

  @Get('recommended')
  async findRecommended(@Session() session: UserSession | null) {
    return this.coursesService.findRecommended(session);
  }

  @ApiExcludeEndpoint()
  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Body() createCourseDto: CreateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.create(createCourseDto, session);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession | null,
  ) {
    if (session && this.authorizationService.isAdmin(session)) {
      return this.coursesService.findOneForAdmin(id);
    }
    if (
      session &&
      (await this.courseOwnership.validateCourseOwnership(id, session))
    ) {
      return this.coursesService.findOneForInstructor(id, session);
    }
    return this.coursesService.findOne(id, session?.user.id);
  }

  @Get(':id/preview')
  async findOnePublic(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession | null,
  ) {
    return this.coursesService.findOne(id, session?.user.id);
  }

  @Get(':id/related')
  async findRelated(@Param('id', ParseIntPipe) id: number) {
    return this.coursesService.findRelated(id);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCourseDto: UpdateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.update(id, updateCourseDto, session);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.remove(id, session);
  }

  @ApiExcludeEndpoint()
  @Post(':id/submit-for-review')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  @RequireCourseOwnership('id')
  submitForReview(@Param('id', ParseIntPipe) id: number) {
    return this.courseReviewService.submitForReview(id);
  }

  @ApiExcludeEndpoint()
  @Post(':id/publish')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  publish(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    this.assertAdminOnly(session, 'publish a course');
    return this.courseReviewService.publish(id);
  }

  @ApiExcludeEndpoint()
  @Post(':id/request-changes')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  requestChanges(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PostFeedbackDto,
    @Session() session: UserSession,
  ) {
    this.assertAdminOnly(session, 'request changes on a course');
    return this.courseReviewService.requestChanges(
      id,
      session.user.id,
      dto.message,
    );
  }

  @ApiExcludeEndpoint()
  @Post(':id/reject')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PostFeedbackDto,
    @Session() session: UserSession,
  ) {
    this.assertAdminOnly(session, 'reject a course');
    return this.courseReviewService.reject(id, session.user.id, dto.message);
  }

  @ApiExcludeEndpoint()
  @Get(':id/review-events')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireCourseOwnership('id')
  getReviewThread(@Param('id', ParseIntPipe) id: number) {
    return this.courseReviewService.getThread(id);
  }

  @ApiExcludeEndpoint()
  @Post(':id/review-events/feedback')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  @RequireCourseOwnership('id')
  postFeedback(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PostFeedbackDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.postFeedback(
      id,
      session.user.id,
      this.authorizationService.isAdmin(session) ? 'admin' : 'instructor',
      dto.message,
    );
  }

  @ApiExcludeEndpoint()
  @Post(':id/review-events/split-offers')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  @RequireCourseOwnership('id')
  proposeSplitOffer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ProposeSplitDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.proposeOrCounter(
      id,
      session.user.id,
      this.authorizationService.isAdmin(session) ? 'admin' : 'instructor',
      dto.percentage,
      session.user.id,
    );
  }

  @ApiExcludeEndpoint()
  @Patch(':id/review-events/split-offers/:offerId')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  respondSplitOffer(
    @Param('offerId', ParseIntPipe) offerId: number,
    @Body() dto: RespondSplitDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.respond(
      offerId,
      dto.action,
      session.user.id,
    );
  }

  @ApiExcludeEndpoint()
  @Get(':id/enrollments')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findEnrollments(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    const params = { page: query.page ?? 1, limit: query.limit };
    if (this.authorizationService.isAdmin(session)) {
      return this.enrollmentsService.findAllForAdmin({
        courseId: id,
        ...params,
      });
    }
    return this.enrollmentsService.findAllForInstructor(session, {
      courseId: id,
      ...params,
    });
  }

  @ApiExcludeEndpoint()
  @Get(':id/wishlists')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findWishlists(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    const params = { page: query.page ?? 1, limit: query.limit };
    if (this.authorizationService.isAdmin(session)) {
      return this.wishlistsService.findByCourseForAdmin(id, params);
    }
    return this.wishlistsService.findByCourseForInstructor(id, session, params);
  }

  @ApiExcludeEndpoint()
  @Get(':id/students')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findStudents(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: CourseStudentsQueryDto,
  ) {
    const params = {
      page: query.page ?? 1,
      limit: query.limit,
      search: query.search,
      sectionId: query.sectionId,
    };
    if (this.authorizationService.isAdmin(session)) {
      return this.studentsService.findByCourseForAdmin(id, params);
    }
    return this.studentsService.findByCourseForInstructor(id, session, params);
  }

  @ApiExcludeEndpoint()
  @Get(':id/attendance-summary')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getAttendanceSummary(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.getCourseAttendanceSummary(id, session);
  }

  private assertAdminOnly(session: UserSession, action: string) {
    if (!this.authorizationService.isAdmin(session)) {
      throw new ForbiddenException(`Only platform admins can ${action}`);
    }
  }
}
