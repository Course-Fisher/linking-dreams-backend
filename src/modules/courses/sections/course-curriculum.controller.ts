import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SectionsService } from './sections.service';

@ApiTags('Sections')
@ApiBearerAuth()
@Controller('courses/:courseId/curriculum')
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
