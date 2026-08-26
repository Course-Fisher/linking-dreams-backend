import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CourseOwnershipService } from '@shared/course-ownership.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleAnnouncementsService } from './module-announcements.service';

@ApiTags('Module Announcements')
@ApiBearerAuth()
@Controller()
export class ModuleAnnouncementsController {
  constructor(
    private readonly moduleAnnouncementsService: ModuleAnnouncementsService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @Get('modules/:moduleId/announcements')
  async findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.moduleAnnouncementsService.findAllForInstructor(
        moduleId,
        session,
      );
    }
    return this.moduleAnnouncementsService.findAllForStudent(moduleId, session);
  }

  @Get('module-announcements/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.findOne(id, session);
  }
}
