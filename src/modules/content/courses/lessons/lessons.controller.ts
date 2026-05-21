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
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { LessonsService } from './lessons.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';
import { SearchQueryDto } from '../../../../common/dto/pagination.dto';
import { ReorderDto } from '../../../../common/dto/reorder.dto';

@Controller('sections/:sectionId/lessons')
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Post()
  @Roles(['instructor'])
  create(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() createLessonDto: CreateLessonDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.create(sectionId, createLessonDto, session);
  }

  @Get()
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Query() query: SearchQueryDto,
  ) {
    return this.lessonsService.findAllBySection(sectionId, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  findOne(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (session.user.role === 'admin')
      return this.lessonsService.findOneForAdmin(id, sectionId);
    if (session.user.role === 'instructor')
      return this.lessonsService.findOneForInstructor(id, sectionId, session);
    return this.lessonsService.findOneForStudent(id, sectionId);
  }

  @Patch('reorder')
  @Roles(['admin', 'instructor'])
  async reorder(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.reorder(sectionId, reorderDto.orders, session);
  }

  @Patch(':id')
  @Roles(['admin', 'instructor'])
  update(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateLessonDto: UpdateLessonDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.update(id, sectionId, updateLessonDto, session);
  }

  @Delete(':id')
  @Roles(['admin', 'instructor'])
  remove(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.remove(id, sectionId, session);
  }
}
