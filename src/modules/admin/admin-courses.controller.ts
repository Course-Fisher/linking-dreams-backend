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
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ReorderDto } from '../../common/dto/reorder.dto';
import { AnnouncementsService } from '../content/courses/announcements/announcements.service';
import { AnnouncementsQueryDto } from '../content/courses/announcements/dto/announcements-query.dto';
import { CoursesService } from '../content/courses/courses.service';
import { CourseReviewService } from '../content/courses/course-review/course-review.service';
import { PostFeedbackDto } from '../content/courses/course-review/dto/post-feedback.dto';
import { ProposeSplitDto } from '../content/courses/course-review/dto/propose-split.dto';
import { RespondSplitDto } from '../content/courses/course-review/dto/respond-split.dto';
import { CoursesQueryDto } from '../content/courses/dto/courses-query.dto';
import { CreateCourseDto } from '../content/courses/dto/create-course.dto';
import { UpdateCourseDto } from '../content/courses/dto/update-course.dto';
import { EnrollmentsService } from '../content/enrollments/enrollments.service';
import { CreateResourceDto } from '../content/courses/resources/dto/create-resource.dto';
import { ResourcesQueryDto } from '../content/courses/resources/dto/resources-query.dto';
import { ResourcesService } from '../content/courses/resources/resources.service';
import { ReviewsService } from '../content/courses/reviews/reviews.service';
import { ReviewsQueryDto } from '../content/courses/reviews/dto/reviews-query.dto';
import { SectionsService } from '../content/courses/sections/sections.service';
import { StudentsService } from '../content/students/students.service';
import { WishlistsService } from '../content/wishlists/wishlists.service';

@Controller('admin/courses')
export class AdminCoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly courseReviewService: CourseReviewService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly announcementsService: AnnouncementsService,
    private readonly reviewsService: ReviewsService,
    private readonly sectionsService: SectionsService,
    private readonly studentsService: StudentsService,
    private readonly wishlistsService: WishlistsService,
    private readonly resourcesService: ResourcesService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Body() createCourseDto: CreateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.create(createCourseDto, session);
  }

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findAll(@Query() query: CoursesQueryDto) {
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
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.coursesService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCourseDto: UpdateCourseDto,
    @Session() session: UserSession,
  ) {
    return this.coursesService.update(id, updateCourseDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.coursesService.remove(id, session);
  }

  @Post(':id/publish')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  publish(@Param('id', ParseIntPipe) id: number) {
    return this.courseReviewService.publish(id);
  }

  @Get(':id/review-events')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  getReviewThread(@Param('id', ParseIntPipe) id: number) {
    return this.courseReviewService.getThread(id);
  }

  @Post(':id/review-events/feedback')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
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

  @Post(':id/review-events/split-offers')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  proposeSplitOffer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ProposeSplitDto,
    @Session() session: UserSession,
  ) {
    return this.courseReviewService.proposeOrCounter(
      id,
      session.user.id,
      'admin',
      dto.percentage,
      session.user.id,
    );
  }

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

  @Get(':id/enrollments')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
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
  findStudents(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.studentsService.findByCourseForAdmin(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/resources')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findResources(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ResourcesQueryDto,
  ) {
    return this.resourcesService.findByCourseForAdmin(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Post(':id/resources')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  createResource(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.create(id, dto, session);
  }

  @Patch(':id/resources/reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorderResources(
    @Param('id', ParseIntPipe) id: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.reorder(id, reorderDto.orders, session);
  }

  @Get(':id/sections')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findSections(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.sectionsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/announcements')
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  findAnnouncements(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: AnnouncementsQueryDto,
  ) {
    return this.announcementsService.findAllByCourse(id, {
      type: query.type,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/reviews')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findReviews(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ReviewsQueryDto,
  ) {
    return this.reviewsService.findAllByCourse(id, {
      studentId: String(query.studentId),
      rating: query.rating,
      isPublished: query.isPublished,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }
}
