import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { CreateQuizDto } from './dto/create-quiz.dto';
import { SubmitAttemptDto } from './dto/submit-attempt.dto';
import { UpdateQuizDto } from './dto/update-quiz.dto';
import { QuizzesService } from './quizzes.service';

@ApiTags('Quizzes')
@ApiBearerAuth()
@Controller()
export class QuizzesController {
  constructor(private readonly quizzesService: QuizzesService) {}

  @ApiExcludeEndpoint()
  @Post('courses/:courseId/quizzes')
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateQuizDto,
    @Session() session: UserSession,
  ) {
    return this.quizzesService.create(courseId, dto, session);
  }

  @Get('courses/:courseId/quizzes')
  findAllForCourse(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query('sectionId', new ParseIntPipe({ optional: true }))
    sectionId: number | undefined,
    @Session() session: UserSession,
  ) {
    return this.quizzesService.findAllForCourse(courseId, session, {
      sectionId,
    });
  }

  @Get('quizzes/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.quizzesService.findOne(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch('quizzes/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateQuizDto,
    @Session() session: UserSession,
  ) {
    return this.quizzesService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Delete('quizzes/:id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.quizzesService.remove(id, session);
  }

  @Post('quizzes/:id/attempts')
  submitAttempt(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitAttemptDto,
    @Session() session: UserSession,
  ) {
    return this.quizzesService.submitAttempt(id, dto, session);
  }

  @Get('quizzes/:id/attempts')
  findMyAttempts(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.quizzesService.findMyAttempts(id, session);
  }
}
