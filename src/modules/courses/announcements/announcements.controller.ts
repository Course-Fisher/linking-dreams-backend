import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from '@shared/authorization.service';
import { StudentCourseAccessService } from '@shared/student-course-access.service';
import { AnnouncementsService } from './announcements.service';
import { AnnouncementsQueryDto } from './dto/announcements-query.dto';

@Controller('courses/:courseId/announcements')
export class AnnouncementsController {
  constructor(
    private readonly announcementsService: AnnouncementsService,
    private readonly studentAccess: StudentCourseAccessService,
    private readonly authorizationService: AuthorizationService,
  ) {}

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

    if (this.authorizationService.isAdmin(session)) {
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
    const isAdmin = this.authorizationService.isAdmin(session);
    if (!isAdmin) {
      await this.assertEnrolled(courseId, session);
    }
    return this.announcementsService.findOne(
      id,
      courseId,
      isAdmin ? undefined : session.user.id,
    );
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
