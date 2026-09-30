import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { AuditAction } from '@decorators/audit-action.decorator';
import { ShowcaseService } from './showcase.service';
import {
  SetShowcaseRailDto,
  ShowcaseRailsQueryDto,
} from './dto/set-showcase-rail.dto';

@ApiExcludeController()
@Controller('admin/showcase/rails')
export class AdminShowcaseController {
  constructor(private readonly showcaseService: ShowcaseService) {}

  @Get()
  @MemberHasPermission({ permissions: { courses: ['read'] } })
  list(@Query() query: ShowcaseRailsQueryDto) {
    return this.showcaseService.listRails(query);
  }

  @Put()
  @AuditAction({
    resource: 'showcase',
    action: 'set_rail',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  set(@Body() dto: SetShowcaseRailDto, @Session() session: UserSession) {
    return this.showcaseService.setRail(dto, session);
  }

  @Delete(':id')
  @AuditAction({
    resource: 'showcase',
    action: 'remove_rail',
  })
  @MemberHasPermission({ permissions: { courses: ['update'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.showcaseService.removeRail(id, session);
  }
}
