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
import { InstructorContextService } from '../../../../common/shared/instructor-context.service';
import { AuthorizationService } from '../../common/authorization.service';

import { LessonsService } from './lessons.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';
import { SearchQueryDto } from '../../../../common/dto/pagination.dto';
import { ReorderDto } from '../../../../common/dto/reorder.dto';

@Controller('sections/:sectionId/lessons')
export class LessonsController {
  constructor(
    private readonly lessonsService: LessonsService,
    private readonly instructorContext: InstructorContextService,
    private readonly authorizationService: AuthorizationService,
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
  async findOne(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.lessonsService.findOneForAdmin(id, sectionId);
    if (await this.instructorContext.tryResolveInstructorId(session))
      return this.lessonsService.findOneForInstructor(id, sectionId, session);
    return this.lessonsService.findOneForStudent(id, sectionId);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  async reorder(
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
