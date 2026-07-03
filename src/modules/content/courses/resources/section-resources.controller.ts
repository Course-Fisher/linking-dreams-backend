import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { ResourcesQueryDto } from './dto/resources-query.dto';
import { ResourcesService } from './resources.service';

@Controller('sections/:sectionId/resources')
export class SectionResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get()
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Query() query: ResourcesQueryDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.findBySectionForStudent(sectionId, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }
}
