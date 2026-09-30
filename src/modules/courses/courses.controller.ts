import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

import { CoursesService } from './courses.service';
import { CoursesQueryDto } from './dto/courses-query.dto';

class CategoryScopeQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;
}

@ApiTags('Courses')
@OptionalAuth()
@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get()
  async findAll(@Query() query: CoursesQueryDto) {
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
  async findRecommended(
    @Session() session: UserSession | null,
    @Query() query: CategoryScopeQueryDto,
  ) {
    return this.coursesService.findRecommended(session, 10, query.categoryId);
  }

  @Get('showcase')
  async findShowcase(
    @Session() session: UserSession | null,
    @Query() query: CategoryScopeQueryDto,
  ) {
    return this.coursesService.findShowcase(session, query.categoryId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession | null,
  ) {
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
}
