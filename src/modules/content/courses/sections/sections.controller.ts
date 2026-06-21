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

import { SectionsService } from './sections.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { SearchQueryDto } from '../../../../common/dto/pagination.dto';
import { ReorderDto } from '../../../../common/dto/reorder.dto';

@Controller('courses/:courseId/sections')
export class SectionsController {
  constructor(
    private readonly sectionsService: SectionsService,
    private readonly instructorContext: InstructorContextService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createSectionDto: CreateSectionDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.create(courseId, createSectionDto, session);
  }

  @Get()
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: SearchQueryDto,
  ) {
    return this.sectionsService.findAllByCourse(courseId, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  async findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.sectionsService.findOneForAdmin(id, courseId);
    if (await this.instructorContext.tryResolveInstructorId(session))
      return this.sectionsService.findOneForInstructor(id, courseId, session);
    return this.sectionsService.findOneForStudent(id, courseId);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  async reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.reorder(courseId, reorderDto.orders, session);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateSectionDto: UpdateSectionDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.update(id, courseId, updateSectionDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.remove(id, courseId, session);
  }
}
