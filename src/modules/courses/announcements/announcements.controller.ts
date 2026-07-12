import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '@shared/authorization.service';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { AnnouncementsService } from './announcements.service';
import { AnnouncementsQueryDto } from './dto/announcements-query.dto';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';

@Controller('courses/:courseId/announcements')
export class AnnouncementsController {
  constructor(
    private readonly announcementsService: AnnouncementsService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly authorizationService: AuthorizationService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  @Post()
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createDto: CreateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.create(courseId, createDto, session);
  }

  @Get()
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: AnnouncementsQueryDto,
    @Session() session: UserSession,
  ) {
    const params = {
      type: query.type,
      sectionId: query.sectionId,
      lessonId: query.lessonId,
      page: query.page ?? 1,
      limit: query.limit,
    };

    if (await this.isStaffForCourse(courseId, session)) {
      return this.announcementsService.findAllByCourse(courseId, params);
    }

    await this.assertEnrolled(courseId, session);
    return this.announcementsService.findAllByCourseForUser(
      courseId,
      session.user.id,
      params,
    );
  }

  @Get(':id')
  async findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.announcementsService.findOneForAdmin(id, courseId);
    }
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.announcementsService.findOneForInstructor(
        id,
        courseId,
        session,
      );
    }
    await this.assertEnrolled(courseId, session);
    return this.announcementsService.findOne(id, courseId, session.user.id);
  }

  @Patch(':id')
  update(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.update(id, courseId, updateDto, session);
  }

  @Delete(':id')
  remove(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.remove(id, courseId, session);
  }

  private async isStaffForCourse(courseId: number, session: UserSession) {
    if (this.authorizationService.isAdmin(session)) return true;
    return this.courseOwnership.validateCourseOwnership(courseId, session);
  }

  private async assertEnrolled(courseId: number, session: UserSession) {
    const enrolled = await this.studentAccess.isEnrolled(
      courseId,
      session.user.id,
    );
    if (!enrolled) {
      throw new ForbiddenException(
        'You must be enrolled in this course to view announcements',
      );
    }
  }
}
