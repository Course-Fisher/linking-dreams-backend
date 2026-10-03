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
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequireCourseOwnership } from '@decorators/course-ownership.decorator';
import { RequireCourseScope } from '@decorators/course-scope.decorator';
import { AuditAction } from '@decorators/audit-action.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { CourseScopeGuard } from '@shared/course-scope.guard';
import { MemberScopeService } from '@shared/member-scope.service';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { AttendanceService } from '@modules/learning/attendance/attendance.service';
import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { StudentsService } from '@modules/users/students/students.service';
import { CourseStudentsQueryDto } from '@modules/users/students/dto/course-students-query.dto';
import { WishlistsService } from '@modules/courses/wishlists/wishlists.service';
import { CoursesService } from './courses.service';
import { CourseReviewService } from './course-review/course-review.service';
import { PostFeedbackDto } from './course-review/dto/post-feedback.dto';
import { SetSplitDto } from './course-review/dto/set-split.dto';
import { CoursesQueryDto } from './dto/courses-query.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@ApiExcludeController()
@Controller('admin/courses')
@UseGuards(CourseOwnershipGuard, CourseScopeGuard)
export class AdminCoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly courseReviewService: CourseReviewService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly studentsService: StudentsService,
    private readonly wishlistsService: WishlistsService,
    private readonly attendanceService: AttendanceService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: CoursesQueryDto,
  ) {
    return this.coursesService.findAllForAdmin({
      scopeCondition: await this.memberScope.courseCondition(session),
      search: query.search,
      isPublished: query.isPublished,
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
      categoryId: query.categoryId,
      teacherId: query.teacherId,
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
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Body() createCourseDto: CreateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.create(createCourseDto, session);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireCourseScope('id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.coursesService.findOneForAdmin(id);
  }

  @Patch(':id')
  @AuditAction({
    resource: 'courses',
    action: 'update',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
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
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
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
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  @RequireCourseOwnership('id')
  submitForReview(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.submitForReview(
      id,
      session.user.id,
      'admin',
    );
  }

  @Post(':id/publish')
  @AuditAction({
    resource: 'courses',
    action: 'publish',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  publish(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.publish(id, session.user.id);
  }

  @Post(':id/request-changes')
  @AuditAction({
    resource: 'courses',
    action: 'request_changes',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  requestChanges(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PostFeedbackDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.requestChanges(
      id,
      session.user.id,
      dto.message,
    );
  }

  @Post(':id/reject')
  @AuditAction({
    resource: 'courses',
    action: 'reject',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PostFeedbackDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.reject(id, session.user.id, dto.message);
  }

  @Get(':id/review-events')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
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
      'admin',
      dto.message,
    );
  }

  @Patch(':id/split')
  @AuditAction({
    resource: 'courses',
    action: 'revenue_split_changed',
    table: 'courses',
    courseFrom: 'params.id',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  setSplit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetSplitDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.setSplit(
      id,
      session.user.id,
      dto.percentage,
    );
  }

  @Get(':id/enrollments')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireCourseScope('id')
  findEnrollments(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.enrollmentsService.findAllForAdmin({
      courseId: id,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/wishlists')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireCourseScope('id')
  findWishlists(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.wishlistsService.findByCourseForAdmin(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/students')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireCourseScope('id')
  findStudents(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CourseStudentsQueryDto,
  ) {
    return this.studentsService.findByCourseForAdmin(id, {
      page: query.page ?? 1,
      limit: query.limit,
      search: query.search,
      sectionId: query.sectionId,
    });
  }

  @Get(':id/attendance-summary')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireCourseScope('id')
  getAttendanceSummary(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.getCourseAttendanceSummary(id, session);
  }
}
