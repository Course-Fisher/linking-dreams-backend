import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { GradeSubmissionDto } from '../content/courses/resources/dto/grade-submission.dto';
import { UpdateResourceDto } from '../content/courses/resources/dto/update-resource.dto';
import { ResourceSubmissionsService } from '../content/courses/resources/resource-submissions.service';
import { ResourcesService } from '../content/courses/resources/resources.service';

@Controller('instructor/resources')
export class InstructorResourcesController {
  constructor(
    private readonly resourcesService: ResourcesService,
    private readonly submissionsService: ResourceSubmissionsService,
  ) {}

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.update(id, dto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.remove(id, session);
  }

  @Get(':id/submissions')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  listSubmissions(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.listForAssignment(id, session);
  }

  @Patch('submissions/:submissionId')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  gradeSubmission(
    @Param('submissionId', ParseIntPipe) submissionId: number,
    @Body() dto: GradeSubmissionDto,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.grade(submissionId, dto, session);
  }
}
