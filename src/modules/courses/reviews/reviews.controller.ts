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
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReviewsQueryDto } from './dto/reviews-query.dto';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiTags('Reviews')
@ApiBearerAuth()
@Controller('courses/:courseId/reviews')
export class ReviewsController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly authorizationService: AuthorizationService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Post()
  @AuditAction({ resource: 'reviews', action: 'create', table: 'reviews' })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createReviewDto: CreateReviewDto,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.create(courseId, createReviewDto, session);
  }

  @Get()
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: ReviewsQueryDto,
    @Session() session: UserSession,
  ) {
    if (await this.isStaffForCourse(courseId, session)) {
      await this.memberScope.assertCoursesInScope(session, [courseId]);
      return this.reviewsService.findAllByCourseForStaff(courseId, {
        studentId: query.studentId ? String(query.studentId) : undefined,
        rating: query.rating,
        isPublished: query.isPublished,
        page: query.page ?? 1,
        limit: query.limit,
      });
    }

    const enrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!enrolled) {
      throw new ForbiddenException(
        'You must be enrolled in this course to view reviews',
      );
    }
    return this.reviewsService.findAllByCourse(courseId, {
      rating: query.rating,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.reviewsService.findOneForAdmin(id);
    }
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.reviewsService.findOneForInstructor(id, session);
    }
    return this.reviewsService.findOne(id);
  }

  @Patch(':id')
  @AuditAction({ resource: 'reviews', action: 'update', table: 'reviews' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateReviewDto: UpdateReviewDto,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.update(id, updateReviewDto, session);
  }

  @Delete(':id')
  @AuditAction({ resource: 'reviews', action: 'delete', table: 'reviews' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.remove(id, session);
  }

  private async isStaffForCourse(courseId: number, session: UserSession) {
    if (this.authorizationService.isAdmin(session)) return true;
    return this.courseOwnership.validateCourseOwnership(courseId, session);
  }
}
