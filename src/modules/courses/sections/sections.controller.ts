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
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequireCourseScope } from '@decorators/course-scope.decorator';
import { RequirePermission } from '@decorators/require-permission.decorator';
import { CourseScopeGuard } from '@shared/course-scope.guard';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { PermissionGuard } from '@shared/permission.guard';
import { SearchQueryDto } from '@dto/pagination.dto';
import { ReorderDto } from '@dto/reorder.dto';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { SectionsService } from './sections.service';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiTags('Sections')
@ApiBearerAuth()
@Controller('courses/:courseId/sections')
@UseGuards(CourseOwnershipGuard, CourseScopeGuard, PermissionGuard)
@RequireCourseScope('courseId')
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  @ApiExcludeEndpoint()
  @Post()
  @AuditAction({
    resource: 'sections',
    action: 'create',
    table: 'sections',
    courseFrom: 'params.courseId',
  })
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createSectionDto: CreateSectionDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.create(courseId, createSectionDto, session);
  }

  @ApiExcludeEndpoint()
  @Get()
  @RequirePermission({ courses: ['read'] })
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: SearchQueryDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.findAllByCourse(
      courseId,
      {
        search: query.search,
        page: query.page ?? 1,
        limit: query.limit,
      },
      session,
    );
  }

  @ApiExcludeEndpoint()
  @Get(':id')
  @RequirePermission({ courses: ['read'] })
  findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.findOneForInstructor(id, courseId, session);
  }

  @ApiExcludeEndpoint()
  @Patch('reorder')
  @AuditAction({
    resource: 'sections',
    action: 'update',
    table: 'sections',
    courseFrom: 'params.courseId',
  })
  @RequirePermission({ courses: ['update'] })
  reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.reorder(courseId, reorderDto.orders, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @AuditAction({
    resource: 'sections',
    action: 'update',
    table: 'sections',
    courseFrom: 'params.courseId',
  })
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateSectionDto: UpdateSectionDto,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.update(id, courseId, updateSectionDto, session);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @AuditAction({
    resource: 'sections',
    action: 'delete',
    table: 'sections',
    courseFrom: 'params.courseId',
  })
  @RequirePermission({ courses: ['delete'] })
  remove(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.sectionsService.remove(id, courseId, session);
  }
}
