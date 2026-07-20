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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CreateAnswerDto } from './dto/create-answer.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { QuestionsQueryDto } from './dto/questions-query.dto';
import { UpdateAnswerDto } from './dto/update-answer.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { QaService } from './qa.service';

@ApiTags('Q&A')
@ApiBearerAuth()
@Controller()
export class QaController {
  constructor(private readonly qaService: QaService) {}

  @Post('courses/:courseId/questions')
  createQuestion(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateQuestionDto,
    @Session() session: UserSession,
  ) {
    return this.qaService.createQuestion(courseId, dto, session);
  }

  @Get('courses/:courseId/questions')
  findQuestions(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: QuestionsQueryDto,
    @Session() session: UserSession,
  ) {
    return this.qaService.findQuestionsForCourse(courseId, session, {
      page: query.page ?? 1,
      limit: query.limit,
      sectionId: query.sectionId,
    });
  }

  @Get('questions/:id')
  findQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.qaService.findQuestion(id, session);
  }

  @Patch('questions/:id')
  updateQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateQuestionDto,
    @Session() session: UserSession,
  ) {
    return this.qaService.updateQuestion(id, dto, session);
  }

  @Delete('questions/:id')
  removeQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.qaService.removeQuestion(id, session);
  }

  @Post('questions/:id/answers')
  createAnswer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateAnswerDto,
    @Session() session: UserSession,
  ) {
    return this.qaService.createAnswer(id, dto, session);
  }

  @Patch('answers/:id')
  updateAnswer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAnswerDto,
    @Session() session: UserSession,
  ) {
    return this.qaService.updateAnswer(id, dto, session);
  }

  @Delete('answers/:id')
  removeAnswer(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.qaService.removeAnswer(id, session);
  }
}
