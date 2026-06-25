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
import { CreateSectionDto } from '../../content/courses/sections/dto/create-section.dto';
import { UpdateSectionDto } from '../../content/courses/sections/dto/update-section.dto';
import { SectionsService } from '../../content/courses/sections/sections.service';

@Controller('instructor/courses/:courseId/sections')
export class InstructorSectionsController {
  constructor(
    private readonly sectionsService: SectionsService,
    private readonly courseOwnership: CourseOwnershipService,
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
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
    @Query() query: SearchQueryDto,
  ) {
    await this.courseOwnership.assertCourseOwnership(courseId, session);
    return this.sectionsService.findAllByCourse(courseId, {
      search: query.search,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.findOneForInstructor(id, courseId, session);
  }

  @Patch('reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorder(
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
