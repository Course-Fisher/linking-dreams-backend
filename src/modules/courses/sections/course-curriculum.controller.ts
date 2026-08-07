import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SectionsService } from './sections.service';
import { RequireCourseScope } from '@decorators/course-scope.decorator';
import { CourseScopeGuard } from '@shared/course-scope.guard';

@ApiTags('Sections')
@ApiBearerAuth()
@Controller('courses/:courseId/curriculum')
@UseGuards(CourseScopeGuard)
@RequireCourseScope('courseId')
export class CourseCurriculumController {
  constructor(private readonly sectionsService: SectionsService) {}

  @Get()
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.findAllForEnrolledStudent(courseId, session);
  }
}
