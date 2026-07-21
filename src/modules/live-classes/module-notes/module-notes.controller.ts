import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { CourseOwnershipService } from '@shared/course-ownership.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleNotesService } from './module-notes.service';
import { CreateModuleNoteDto } from './dto/create-module-note.dto';
import { UpdateModuleNoteDto } from './dto/update-module-note.dto';

@ApiTags('Module Notes')
@ApiBearerAuth()
@Controller()
export class ModuleNotesController {
  constructor(
    private readonly moduleNotesService: ModuleNotesService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @ApiExcludeEndpoint()
  @Post('modules/:moduleId/notes')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleNoteDto,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.create(moduleId, dto, session);
  }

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

  @ApiExcludeEndpoint()
  @Patch('module-notes/:id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleNoteDto,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Delete('module-notes/:id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleNotesService.remove(id, session);
  }
}
