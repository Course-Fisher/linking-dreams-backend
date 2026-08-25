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
import { ApiExcludeController } from '@nestjs/swagger';

import { RequireSectionOwnership } from '@decorators/course-ownership.decorator';
import { RequirePermission } from '@decorators/require-permission.decorator';
import { CourseOwnershipGuard } from '@shared/course-ownership.guard';
import { AuthorizationService } from '@shared/authorization.service';
import { PermissionGuard } from '@shared/permission.guard';
import { SearchQueryDto } from '@dto/pagination.dto';
import { ReorderDto } from '@dto/reorder.dto';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';
import { LessonsService } from './lessons.service';
import { RequireSectionScope } from '@decorators/course-scope.decorator';
import { CourseScopeGuard } from '@shared/course-scope.guard';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiExcludeController()
@Controller('sections/:sectionId/lessons')
@UseGuards(CourseOwnershipGuard, CourseScopeGuard, PermissionGuard)
@RequireSectionScope('sectionId')
export class LessonsController {
  constructor(
    private readonly lessonsService: LessonsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Post()
  @AuditAction({
    resource: 'lessons',
    action: 'create',
    table: 'lessons',
  })
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() createLessonDto: CreateLessonDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.create(sectionId, createLessonDto, session);
  }

  @Get()
  @RequirePermission({ courses: ['read'] })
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
  @RequirePermission({ courses: ['read'] })
  findOne(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.lessonsService.findOneForAdmin(id, sectionId);
    }
    return this.lessonsService.findOneForInstructor(id, sectionId, session);
  }

  @Patch('reorder')
  @AuditAction({
    resource: 'lessons',
    action: 'update',
    table: 'lessons',
  })
  @RequirePermission({ courses: ['update'] })
  reorder(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.reorder(sectionId, reorderDto.orders, session);
  }

  @Patch(':id')
  @AuditAction({
    resource: 'lessons',
    action: 'update',
    table: 'lessons',
  })
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateLessonDto: UpdateLessonDto,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.update(id, sectionId, updateLessonDto, session);
  }

  @Delete(':id')
  @AuditAction({
    resource: 'lessons',
    action: 'delete',
    table: 'lessons',
  })
  @RequirePermission({ courses: ['delete'] })
  remove(
    @Param('sectionId', ParseIntPipe) sectionId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.lessonsService.remove(id, sectionId, session);
  }
}
