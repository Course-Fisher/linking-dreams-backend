import { Controller, Get, Param, Query } from '@nestjs/common';
import { OptionalAuth } from '@thallesp/nestjs-better-auth';
import { ApiTags } from '@nestjs/swagger';

import { CoursesQueryDto } from '../dto/courses-query.dto';
import { CategoriesService } from './categories.service';

@ApiTags('Categories')
@OptionalAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  async findAll() {
    return this.categoriesService.findAll();
  }

  @Get(':id/courses')
  async findCourses(@Param('id') id: string, @Query() query: CoursesQueryDto) {
    return this.categoriesService.findCourses(id, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
      isFeatured: query.isFeatured,
      level: query.level,
      type: query.type,
      sortBy: query.sortBy,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      minRating: query.minRating,
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.categoriesService.findOne(id);
  }
}
