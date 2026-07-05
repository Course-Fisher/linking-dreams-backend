import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AnnouncementsService } from './announcements/announcements.service';
import { ReviewsService } from './reviews/reviews.service';
import { SectionsService } from './sections/sections.service';
import { ResourcesService } from './resources/resources.service';
import { CoursesService } from './courses.service';
import { CoursesQueryDto } from './dto/courses-query.dto';
import { ResourcesQueryDto } from './resources/dto/resources-query.dto';

@OptionalAuth()
@Controller('courses')
export class CoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly announcementsService: AnnouncementsService,
    private readonly reviewsService: ReviewsService,
    private readonly sectionsService: SectionsService,
    private readonly resourcesService: ResourcesService,
  ) {}

  @Get()
  async findAll(@Query() query: CoursesQueryDto) {
    return this.coursesService.findAll({
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
      categoryId: query.categoryId,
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

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.coursesService.findOne(id);
  }

  @Get(':id/announcements')
  async findAnnouncements(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.announcementsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/reviews')
  async findReviews(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.reviewsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/sections')
  async findSections(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.sectionsService.findAllByCourse(id, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id/resources')
  async findResources(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
    @Query() query: ResourcesQueryDto,
  ) {
    return this.resourcesService.findByCourse(id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }
}
