import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleResourcesService } from './module-resources.service';
import { CreateModuleResourceDto } from './dto/create-module-resource.dto';
import { UpdateModuleResourceDto } from './dto/update-module-resource.dto';

@ApiTags('Module Resources')
@ApiBearerAuth()
@Controller()
export class ModuleResourcesController {
  constructor(
    private readonly moduleResourcesService: ModuleResourcesService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @ApiExcludeEndpoint()
  @Post('modules/:moduleId/resources')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleResourceDto,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.create(moduleId, dto, session);
  }

  @Get('modules/:moduleId/resources')
  async findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.moduleResourcesService.findAllForInstructor(
        moduleId,
        session,
      );
    }
    return this.moduleResourcesService.findAllForStudent(moduleId, session);
  }

  @ApiExcludeEndpoint()
  @Patch('modules/:moduleId/resources/reorder')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  reorder(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() reorderDto: ReorderDto,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.reorder(
      moduleId,
      reorderDto.orders,
      session,
    );
  }

  @Get('module-resources/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.findOne(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch('module-resources/:id')
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleResourceDto,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Delete('module-resources/:id')
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.remove(id, session);
  }
}
