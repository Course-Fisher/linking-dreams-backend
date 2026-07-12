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
import { AnnouncementsQueryDto } from './dto/announcements-query.dto';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { AnnouncementsService } from './announcements.service';

@Controller('sections/:sectionId/announcements')
@UseGuards(CourseOwnershipGuard)
export class SectionAnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  @RequireSectionOwnership('sectionId')
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Query() query: AnnouncementsQueryDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.findBySectionForStaff(
      sectionId,
      session,
      {
        type: query.type,
        lessonId: query.lessonId,
        page: query.page ?? 1,
        limit: query.limit,
      },
    );
  }

  @Post()
  @MemberHasPermission({ permissions: { announcements: ['create'] } })
  create(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() createDto: CreateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.createForSection(
      sectionId,
      createDto,
      session,
    );
  }
}
