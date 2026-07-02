import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { LessonsService } from './lessons.service';
import { SearchQueryDto } from '../../../../common/dto/pagination.dto';

@Controller('sections/:sectionId/lessons')
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Get()
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Query() query: SearchQueryDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.findAllBySectionForStudent(sectionId, session, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  findOne(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.findOneForStudent(id, sectionId, session);
  }
}
