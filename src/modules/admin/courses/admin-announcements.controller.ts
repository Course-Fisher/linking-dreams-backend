import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { AnnouncementsQueryDto } from '@modules/courses/announcements/dto/announcements-query.dto';
import { CreateAnnouncementDto } from '@modules/courses/announcements/dto/create-announcement.dto';
import { UpdateAnnouncementDto } from '@modules/courses/announcements/dto/update-announcement.dto';
import { AnnouncementsService } from '@modules/courses/announcements/announcements.service';

@Controller('admin/courses/:courseId/announcements')
export class AdminAnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Post()
  @MemberHasPermission({ permissions: { announcements: ['create'] } })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createDto: CreateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.create(courseId, createDto, session);
  }

  @Get()
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: AnnouncementsQueryDto,
  ) {
    return this.announcementsService.findAllByCourse(courseId, {
      type: query.type,
      sectionId: query.sectionId,
      lessonId: query.lessonId,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.announcementsService.findOneForAdmin(id, courseId);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { announcements: ['update'] } })
  update(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.update(id, courseId, updateDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { announcements: ['delete'] } })
  remove(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.remove(id, courseId, session);
  }
}
