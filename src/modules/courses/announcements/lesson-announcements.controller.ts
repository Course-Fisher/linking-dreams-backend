import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { AnnouncementsQueryDto } from './dto/announcements-query.dto';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { AnnouncementsService } from './announcements.service';

@ApiExcludeController()
@Controller('lessons/:lessonId/announcements')
export class LessonAnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  findAll(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Query() query: AnnouncementsQueryDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.findByLessonForInstructor(
      lessonId,
      session,
      { page: query.page ?? 1, limit: query.limit },
    );
  }

  @Post()
  @MemberHasPermission({ permissions: { announcements: ['create'] } })
  create(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() createDto: CreateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.createForLesson(
      lessonId,
      createDto,
      session,
    );
  }
}
