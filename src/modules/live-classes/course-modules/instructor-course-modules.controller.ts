import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { ReorderDto } from '@dto/reorder.dto';
import { CourseModulesService } from './course-modules.service';
import { CreateCourseModuleDto } from './dto/create-course-module.dto';
import { UpdateCourseModuleDto } from './dto/update-course-module.dto';
import { isSlotType } from './module-type.util';

@ApiExcludeController()
@Controller('instructor/courses/:courseId/manage-modules')
@UseGuards(PermissionGuard)
export class InstructorCourseModulesController {
  constructor(private readonly courseModulesService: CourseModulesService) {}

  @Post()
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateCourseModuleDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.create(courseId, dto, session);
  }

  @Get()
  @RequirePermission({ courses: ['read'] })
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: PaginationQueryDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.findAllForInstructor(courseId, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('matrix')
  @RequirePermission({ courses: ['read'] })
  getMatrix(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.getMatrix(courseId, session);
  }

  @Get('bundles')
  @RequirePermission({ courses: ['read'] })
  getBundles(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.getBundles(courseId, session);
  }

  @Patch('reorder')
  @RequirePermission({ courses: ['update'] })
  reorder(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.reorder(
      courseId,
      reorderDto.orders,
      session,
    );
  }

  @Get(':id')
  @RequirePermission({ courses: ['read'] })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCourseModuleDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.update(id, dto, session);
  }

  @Delete(':id')
  @RequirePermission({ courses: ['delete'] })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    const courseModule = await this.courseModulesService.getModuleOrThrow(id);
    if (isSlotType(courseModule.type)) {
      throw new ForbiddenException(
        'Only platform admins can delete offer, payment, notification, or ad modules',
      );
    }
    return this.courseModulesService.remove(id, session);
  }
}
