import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';
import { ReviewsQueryDto } from '../../content/courses/reviews/dto/reviews-query.dto';
import { UpdateReviewDto } from '../../content/courses/reviews/dto/update-review.dto';
import { ReviewsService } from '../../content/courses/reviews/reviews.service';

@Controller('instructor/courses/:courseId/reviews')
export class InstructorReviewsController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
    @Query() query: ReviewsQueryDto,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    return this.reviewsService.findAllByCourse(courseId, {
      studentId: String(query.studentId),
      rating: query.rating,
      isPublished: query.isPublished,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateReviewDto: UpdateReviewDto,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.update(id, updateReviewDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.remove(id, session);
  }
}
