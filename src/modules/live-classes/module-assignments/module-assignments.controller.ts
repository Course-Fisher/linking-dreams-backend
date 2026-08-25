import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { RequirePermission } from '@decorators/require-permission.decorator';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { PermissionGuard } from '@shared/permission.guard';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleAssignmentsService } from './module-assignments.service';
import { ModuleAssignmentSubmissionsService } from './module-assignment-submissions.service';
import { CreateModuleAssignmentDto } from './dto/create-module-assignment.dto';
import { UpdateModuleAssignmentDto } from './dto/update-module-assignment.dto';
import { SubmitModuleAssignmentDto } from './dto/submit-module-assignment.dto';
import { GradeModuleAssignmentDto } from './dto/grade-module-assignment.dto';

@ApiTags('Module Assignments')
@ApiBearerAuth()
@Controller()
@UseGuards(PermissionGuard)
export class ModuleAssignmentsController {
  constructor(
    private readonly assignmentsService: ModuleAssignmentsService,
    private readonly submissionsService: ModuleAssignmentSubmissionsService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @ApiExcludeEndpoint()
  @Post('modules/:moduleId/assignments')
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.create(moduleId, dto, session);
  }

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

  @ApiExcludeEndpoint()
  @Patch('modules/:moduleId/assignments/reorder')
  @RequirePermission({ courses: ['update'] })
  reorder(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.reorder(
      moduleId,
      reorderDto.orders,
      session,
    );
  }

  @Get('module-assignments/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.findOne(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch('module-assignments/:id')
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Delete('module-assignments/:id')
  @RequirePermission({ courses: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.assignmentsService.remove(id, session);
  }

  @Post('module-assignments/:id/submissions')
  @UseInterceptors(FilesInterceptor('files', 10))
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitModuleAssignmentDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.submissionsService.submit(id, session.user.id, dto, files);
  }

  @ApiExcludeEndpoint()
  @Get('module-assignments/:id/submissions')
  @RequirePermission({ courses: ['read'] })
  listSubmissions(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForAssignment(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch('module-assignment-submissions/:submissionId')
  @RequirePermission({ courses: ['update'] })
  gradeSubmission(
    @Param('submissionId', ParseIntPipe) submissionId: number,
    @Body() dto: GradeModuleAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.grade(submissionId, dto, session);
  }

  @Get('courses/:courseId/module-assignments/submissions/mine')
  listMySubmissions(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForUser(session.user.id, courseId);
  }
}
