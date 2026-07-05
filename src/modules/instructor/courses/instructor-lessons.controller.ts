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
  UseGuards,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { RequireSectionOwnership } from '../../../common/decorators/course-ownership.decorator';
import { CourseOwnershipGuard } from '../../../common/shared/course-ownership.guard';
import { SearchQueryDto } from '../../../common/dto/pagination.dto';
import { ReorderDto } from '../../../common/dto/reorder.dto';
import { CreateLessonDto } from '../../courses/lessons/dto/create-lesson.dto';
import { UpdateLessonDto } from '../../courses/lessons/dto/update-lesson.dto';
import { LessonsService } from '../../courses/lessons/lessons.service';

@Controller('instructor/sections/:sectionId/lessons')
@UseGuards(CourseOwnershipGuard)
export class InstructorLessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() createLessonDto: CreateLessonDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.create(sectionId, createLessonDto, session);
  }

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  @RequireSectionOwnership('sectionId')
  findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Query() query: SearchQueryDto,
  ) {
    return this.lessonsService.findAllBySectionForStaff(sectionId, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.findOneForInstructor(id, sectionId, session);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorder(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.reorder(sectionId, reorderDto.orders, session);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateLessonDto: UpdateLessonDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.update(id, sectionId, updateLessonDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.remove(id, sectionId, session);
  }
}
