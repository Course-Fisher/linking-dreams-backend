import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { ReorderDto } from '@dto/reorder.dto';
import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { ModuleResourcesService } from './module-resources.service';
import { CreateModuleResourceDto } from './dto/create-module-resource.dto';
import { UpdateModuleResourceDto } from './dto/update-module-resource.dto';

@ApiExcludeController()
@Controller('instructor')
@UseGuards(PermissionGuard)
export class InstructorModuleResourcesController {
  constructor(
    private readonly moduleResourcesService: ModuleResourcesService,
  ) {}

  @Post('modules/:moduleId/resources')
  @RequirePermission({ courses: ['create'] })
  create(
    @Param('moduleId', ParseIntPipe) moduleId: number,
    @Body() dto: CreateModuleResourceDto,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.create(moduleId, dto, session);
  }

  @Patch('modules/:moduleId/resources/reorder')
  @RequirePermission({ courses: ['update'] })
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

  @Patch('module-resources/:id')
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateModuleResourceDto,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.update(id, dto, session);
  }

  @Delete('module-resources/:id')
  @RequirePermission({ courses: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moduleResourcesService.remove(id, session);
  }
}
