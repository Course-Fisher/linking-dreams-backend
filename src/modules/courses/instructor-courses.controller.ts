import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequireCourseOwnership } from '@decorators/course-ownership.decorator';
import { RequireCourseScope } from '@decorators/course-scope.decorator';
import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuditAction } from '@decorators/audit-action.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { CourseScopeGuard } from '@shared/course-scope.guard';
import { PermissionGuard } from '@shared/permission.guard';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { AttendanceService } from '@modules/learning/attendance/attendance.service';
import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { StudentsService } from '@modules/users/students/students.service';
import { CourseStudentsQueryDto } from '@modules/users/students/dto/course-students-query.dto';
import { WishlistsService } from '@modules/courses/wishlists/wishlists.service';
import { CoursesService } from './courses.service';
import { CourseReviewService } from './course-review/course-review.service';
import { PostFeedbackDto } from './course-review/dto/post-feedback.dto';
import { CoursesQueryDto } from './dto/courses-query.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@ApiExcludeController()
@Controller('instructor/courses')
@UseGuards(CourseOwnershipGuard, CourseScopeGuard, PermissionGuard)
export class InstructorCoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly courseReviewService: CourseReviewService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly wishlistsService: WishlistsService,
    private readonly attendanceService: AttendanceService,
  ) {}

  @Get()
  @RequirePermission({ courses: ['read'] })
  findAll(@Session() session: UserSession, @Query() query: CoursesQueryDto) {
    return this.coursesService.findAllForInstructor(session, {
      search: query.search,
      isPublished: query.isPublished,
      status: query.status,
      runStatus: query.runStatus,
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

  @Post()
  @AuditAction({
    resource: 'courses',
    action: 'create',
    table: 'courses',
    courseFrom: 'entity.id',
  })
  @RequirePermission({ courses: ['create'] })
  create(
    @Body() createCourseDto: CreateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.create(createCourseDto, session);
  }

  @Get(':id')
  @RequirePermission({ courses: ['read'] })
  @RequireCourseOwnership('id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @AuditAction({
    resource: 'courses',
    action: 'update',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCourseDto: UpdateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.update(id, updateCourseDto, session);
  }

  @Delete(':id')
  @AuditAction({
    resource: 'courses',
    action: 'delete',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @RequirePermission({ courses: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.remove(id, session);
  }

  @Post(':id/submit-for-review')
  @AuditAction({
    resource: 'courses',
    action: 'submit_for_review',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @RequirePermission({ courses: ['update'] })
  @RequireCourseOwnership('id')
  submitForReview(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.submitForReview(
      id,
      session.user.id,
      'instructor',
    );
  }

  @Get(':id/review-events')
  @RequirePermission({ courses: ['read'] })
  @RequireCourseOwnership('id')
  getReviewThread(@Param('id', ParseIntPipe) id: number) {
    return this.courseReviewService.getThread(id);
  }

  @Post(':id/review-events/feedback')
  @AuditAction({
    resource: 'courses',
    action: 'review_feedback',
    courseFrom: 'params.id',
  })
  @RequirePermission({ courses: ['update'] })
  @RequireCourseOwnership('id')
  postFeedback(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PostFeedbackDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.postFeedback(
      id,
      session.user.id,
      'instructor',
      dto.message,
    );
  }

  @Get(':id/enrollments')
  @RequirePermission({ courses: ['read'] })
  @RequireCourseScope('id')
  findEnrollments(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.enrollmentsService.findAllForInstructor(session, {
      courseId: id,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/wishlists')
  @RequirePermission({ courses: ['read'] })
  @RequireCourseScope('id')
  findWishlists(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.wishlistsService.findByCourseForInstructor(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/students')
  @RequirePermission({ courses: ['read'] })
  @RequireCourseScope('id')
  findStudents(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: CourseStudentsQueryDto,
  ) {
    return this.studentsService.findByCourseForInstructor(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
      search: query.search,
      sectionId: query.sectionId,
    });
  }

  @Get(':id/attendance-summary')
  @RequirePermission({ courses: ['read'] })
  @RequireCourseScope('id')
  getAttendanceSummary(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.getCourseAttendanceSummary(id, session);
  }
}
