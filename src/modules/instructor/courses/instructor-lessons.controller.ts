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
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { CourseOwnershipService } from '../../../common/shared/course-ownership.service';
import { SearchQueryDto } from '../../../common/dto/pagination.dto';
import { ReorderDto } from '../../../common/dto/reorder.dto';
import { CreateLessonDto } from '../../content/courses/lessons/dto/create-lesson.dto';
import { UpdateLessonDto } from '../../content/courses/lessons/dto/update-lesson.dto';
import { LessonsService } from '../../content/courses/lessons/lessons.service';

@Controller('instructor/sections/:sectionId/lessons')
export class InstructorLessonsController {
  constructor(
    private readonly lessonsService: LessonsService,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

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
  async findAll(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Session() session: UserSession,
    @Query() query: SearchQueryDto,
  ) {
    await this.courseOwnership.assertSectionOwnership(sectionId, session);
    return this.lessonsService.findAllBySection(sectionId, {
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
