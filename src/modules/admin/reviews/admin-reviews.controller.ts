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

import { ReviewsQueryDto } from '@modules/courses/reviews/dto/reviews-query.dto';
import { UpdateReviewDto } from '@modules/courses/reviews/dto/update-review.dto';
import { ReviewsService } from '@modules/courses/reviews/reviews.service';

@Controller('admin/courses/:courseId/reviews')
export class AdminReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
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
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.findOneForAdmin(id);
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
