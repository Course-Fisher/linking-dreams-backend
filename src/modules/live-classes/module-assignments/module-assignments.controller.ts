import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DOCUMENT_UPLOAD_OPTIONS } from '@utils/upload.util';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CourseOwnershipService } from '@shared/course-ownership.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleAssignmentsService } from './module-assignments.service';
import { ModuleAssignmentSubmissionsService } from './module-assignment-submissions.service';
import { SubmitModuleAssignmentDto } from './dto/submit-module-assignment.dto';

@ApiTags('Module Assignments')
@ApiBearerAuth()
@Controller()
export class ModuleAssignmentsController {
  constructor(
    private readonly assignmentsService: ModuleAssignmentsService,
    private readonly submissionsService: ModuleAssignmentSubmissionsService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @Get('modules/:moduleId/assignments')
  async findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.assignmentsService.findAllForInstructor(moduleId, session);
    }
    return this.assignmentsService.findAllForStudent(moduleId, session);
  }

  @Get('module-assignments/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.findOne(id, session);
  }

  @Post('module-assignments/:id/submissions')
  @UseInterceptors(FilesInterceptor('files', 10, DOCUMENT_UPLOAD_OPTIONS))
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitModuleAssignmentDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.submissionsService.submit(id, session.user.id, dto, files);
  }

  @Get('courses/:courseId/module-assignments/submissions/mine')
  listMySubmissions(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForUser(session.user.id, courseId);
  }
}
