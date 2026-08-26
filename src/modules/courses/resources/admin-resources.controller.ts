import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { UpdateResourceDto } from './dto/update-resource.dto';
import { ResourcesService } from './resources.service';
import { AuditAction } from '@decorators/audit-action.decorator';

@ApiExcludeController()
@Controller('admin/resources')
export class AdminResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Patch(':id')
  @AuditAction({
    resource: 'resources',
    action: 'update',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateResourceDto,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.update(id, dto, session);
  }

  @Delete(':id')
  @AuditAction({
    resource: 'resources',
    action: 'delete',
  })
  @MemberHasPermission({ permissions: { courses: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.remove(id, session);
  }
}
