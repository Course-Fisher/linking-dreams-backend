import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { PermissionGuard } from '@shared/permission.guard';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { ResourcesService } from './resources.service';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiTags('Resources')
@ApiBearerAuth()
@Controller('resources')
@UseGuards(PermissionGuard)
export class ResourcesController {
  constructor(
    private readonly resourcesService: ResourcesService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.resourcesService.findOneForAdmin(id);
    }
    return this.resourcesService.findOne(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @AuditAction({
    resource: 'resources',
    action: 'update',
  })
  @RequirePermission({ courses: ['update'] })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Delete(':id')
  @AuditAction({
    resource: 'resources',
    action: 'delete',
  })
  @RequirePermission({ courses: ['delete'] })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.remove(id, session);
  }
}
