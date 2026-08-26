import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CourseOwnershipService } from '@shared/course-ownership.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleResourcesService } from './module-resources.service';

@ApiTags('Module Resources')
@ApiBearerAuth()
@Controller()
export class ModuleResourcesController {
  constructor(
    private readonly moduleResourcesService: ModuleResourcesService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @Get('modules/:moduleId/resources')
  async findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.moduleResourcesService.findAllForInstructor(
        moduleId,
        session,
      );
    }
    return this.moduleResourcesService.findAllForStudent(moduleId, session);
  }

  @Get('module-resources/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.findOne(id, session);
  }
}
