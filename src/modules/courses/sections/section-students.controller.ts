import { Controller, Get, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { RequireSectionOwnership } from '@decorators/course-ownership.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { SearchQueryDto } from '@dto/pagination.dto';
import { SectionsService } from './sections.service';

@Controller('sections/:sectionId/students')
@UseGuards(CourseOwnershipGuard)
export class SectionStudentsController {
  constructor(private readonly sectionsService: SectionsService) {}

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  @RequireSectionOwnership('sectionId')
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Query() query: SearchQueryDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.findStudentsForSection(sectionId, session, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }
}
