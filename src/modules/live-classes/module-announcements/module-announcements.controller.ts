import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { CourseOwnershipService } from '@shared/course-ownership.service';
import { PermissionGuard } from '@shared/permission.guard';
import { CourseModulesService } from '../course-modules/course-modules.service';
import { ModuleAnnouncementsService } from './module-announcements.service';
import { CreateModuleAnnouncementDto } from './dto/create-module-announcement.dto';
import { UpdateModuleAnnouncementDto } from './dto/update-module-announcement.dto';

@ApiTags('Module Announcements')
@ApiBearerAuth()
@Controller()
@UseGuards(PermissionGuard)
export class ModuleAnnouncementsController {
  constructor(
    private readonly moduleAnnouncementsService: ModuleAnnouncementsService,
    private readonly courseOwnership: CourseOwnershipService,
    private readonly courseModulesService: CourseModulesService,
  ) {}

  @ApiExcludeEndpoint()
  @Post('modules/:moduleId/announcements')
  @RequirePermission({ announcements: ['create'] })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.create(moduleId, dto, session);
  }

  @Get('modules/:moduleId/announcements')
  async findAll(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Session() session: UserSession,
  ) {
    const courseId =
      await this.courseModulesService.resolveModuleCourseId(moduleId);
    if (await this.courseOwnership.validateCourseOwnership(courseId, session)) {
      return this.moduleAnnouncementsService.findAllForInstructor(
        moduleId,
        session,
      );
    }
    return this.moduleAnnouncementsService.findAllForStudent(moduleId, session);
  }

  @Get('module-announcements/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.findOne(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch('module-announcements/:id')
  @RequirePermission({ announcements: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Delete('module-announcements/:id')
  @RequirePermission({ announcements: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleAnnouncementsService.remove(id, session);
  }
}
