import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { LessonsService } from './lessons.service';

@ApiTags('Lessons')
@ApiBearerAuth()
@Controller('lessons')
export class LessonDetailController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.findOneForEnrolledStudent(id, session);
  }
}
