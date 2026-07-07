import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { RequireSectionOwnership } from '@decorators/course-ownership.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { CreateResourceDto } from '@modules/courses/resources/dto/create-resource.dto';
import { ResourcesQueryDto } from '@modules/courses/resources/dto/resources-query.dto';
import { ResourcesService } from '@modules/courses/resources/resources.service';

@Controller('instructor/sections/:sectionId/resources')
@UseGuards(CourseOwnershipGuard)
export class InstructorSectionResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireSectionOwnership('sectionId')
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Query() query: ResourcesQueryDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.findBySectionForInstructor(
      sectionId,
      session,
      { page: query.page ?? 1, limit: query.limit, type: query.type },
    );
  }

  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() dto: CreateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.createForSection(sectionId, dto, session);
  }
}
