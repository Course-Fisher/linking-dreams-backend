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

import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';
import { AnnouncementsQueryDto } from '../../content/courses/announcements/dto/announcements-query.dto';
import { CreateAnnouncementDto } from '../../content/courses/announcements/dto/create-announcement.dto';
import { UpdateAnnouncementDto } from '../../content/courses/announcements/dto/update-announcement.dto';
import { AnnouncementsService } from '../../content/courses/announcements/announcements.service';

@Controller('instructor/courses/:courseId/announcements')
export class InstructorAnnouncementsController {
  constructor(
    private readonly announcementsService: AnnouncementsService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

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
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
    @Query() query: AnnouncementsQueryDto,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    return this.announcementsService.findAllByCourse(courseId, {
      type: query.type,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { announcements: ['read'] } })
  findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.findOneForInstructor(
      id,
      courseId,
      session,
    );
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
