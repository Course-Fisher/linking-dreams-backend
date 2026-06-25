import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';

import { SectionsService } from './sections.service';
import { SearchQueryDto } from '../../../../common/dto/pagination.dto';

@Controller('courses/:courseId/sections')
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  @Get()
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: SearchQueryDto,
  ) {
    return this.sectionsService.findAllByCourse(courseId, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.sectionsService.findOneForStudent(id, courseId);
  }
}
