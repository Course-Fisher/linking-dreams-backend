import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { RequireCourseOwnership } from '../../../common/decorators/course-ownership.decorator';
import { CourseOwnershipGuard } from '../../../common/shared/course-ownership.guard';
import { ReviewsQueryDto } from '../../courses/reviews/dto/reviews-query.dto';
import { UpdateReviewDto } from '../../courses/reviews/dto/update-review.dto';
import { ReviewsService } from '../../courses/reviews/reviews.service';

@Controller('instructor/courses/:courseId/reviews')
@UseGuards(CourseOwnershipGuard)
export class InstructorReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireCourseOwnership('courseId')
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: ReviewsQueryDto,
  ) {
    return this.reviewsService.findAllByCourseForStaff(courseId, {
      studentId: query.studentId ? String(query.studentId) : undefined,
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
