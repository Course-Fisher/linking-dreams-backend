import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { ModuleProgressService } from '@modules/live-classes/module-progress/module-progress.service';
import { UpdateProgressDto } from './dto/update-progress.dto';
import { ProgressService } from './progress.service';

@ApiTags('Progress')
@ApiBearerAuth()
@Controller()
export class ProgressController {
  constructor(
    private readonly progressService: ProgressService,
    private readonly moduleProgressService: ModuleProgressService,
  ) {}

  @Put('lessons/:lessonId/progress')
  recordProgress(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: UpdateProgressDto,
    @Session() session: UserSession,
  ) {
    return this.progressService.recordProgress(lessonId, dto, session);
  }

  @Get('courses/:courseId/progress')
  getCourseProgress(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleProgressService.getCourseProgress(courseId, session);
  }

  @ApiExcludeEndpoint()
  @Get('courses/:courseId/progress/overview')
  getCourseProgressOverview(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.moduleProgressService.getCourseProgressOverview(
      courseId,
      session,
    );
  }
}
