import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CourseOwnershipService } from '@shared/course-ownership.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleNotesService } from './module-notes.service';

@ApiTags('Module Notes')
@ApiBearerAuth()
@Controller()
export class ModuleNotesController {
  constructor(
    private readonly moduleNotesService: ModuleNotesService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @Get('modules/:moduleId/notes')
  async findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.moduleNotesService.findAllForInstructor(moduleId, session);
    }
    return this.moduleNotesService.findAllForStudent(moduleId, session);
  }

  @Get('module-notes/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.findOne(id, session);
  }
}
