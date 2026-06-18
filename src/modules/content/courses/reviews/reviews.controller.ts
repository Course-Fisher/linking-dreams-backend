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
} from '@nestjs/common';
import {
  MemberHasPermission,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { ReviewsService } from './reviews.service';
import { InstructorContextService } from '../../../../common/shared/instructor-context.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReviewsQueryDto } from './dto/reviews-query.dto';

@Controller('courses/:courseId/reviews')
export class ReviewsController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly instructorContext: InstructorContextService,
  ) {}

  @Post()
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createReviewDto: CreateReviewDto,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.create(courseId, createReviewDto, session);
  }

  @Get()
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: ReviewsQueryDto,
  ) {
    return this.reviewsService.findAllByCourse(courseId, {
      studentId: String(query.studentId),
      rating: query.rating,
      isPublished: query.isPublished,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (session.user.role === 'admin')
      return this.reviewsService.findOneForAdmin(id);
    if (await this.instructorContext.tryResolveInstructorId(session))
      return this.reviewsService.findOneForInstructor(id, session);
    return this.reviewsService.findOneForStudent(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { reviews: ['update'] } })
  @Roles(['admin', 'instructor', 'student'])
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateReviewDto: UpdateReviewDto,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.update(id, updateReviewDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { reviews: ['delete'] } })
  @Roles(['admin', 'instructor', 'student'])
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.reviewsService.remove(id, session);
  }
}
