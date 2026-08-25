import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeController, ApiTags } from '@nestjs/swagger';
import {
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { HideContentDto } from './dto/hide-content.dto';
import { ModerateThreadDto } from './dto/moderate-thread.dto';
import { ReportsQueryDto } from './dto/reports-query.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { ForumModerationService } from './forum-moderation.service';

@ApiTags('Course forums, moderation')
@ApiBearerAuth()
@ApiExcludeController()
@Controller('forum')
@UseGuards(PermissionGuard)
export class ForumModerationController {
  constructor(private readonly moderationService: ForumModerationService) {}

  @Patch('threads/:id/moderation')
  @RequirePermission({ forums: ['update'] })
  moderateThread(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ModerateThreadDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.moderateThread(id, dto, session);
  }

  @Patch('threads/:id/hide')
  @RequirePermission({ forums: ['update'] })
  hideThread(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: HideContentDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.hideThread(id, dto, session);
  }

  @Patch('posts/:id/hide')
  @RequirePermission({ forums: ['update'] })
  hidePost(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: HideContentDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.hidePost(id, dto, session);
  }

  @Get('reports')
  @RequirePermission({ forums: ['read'] })
  findReports(
    @Query() query: ReportsQueryDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.findReports(query, session);
  }

  @Patch('reports/:id')
  @RequirePermission({ forums: ['update'] })
  resolveReport(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveReportDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.resolveReport(id, dto, session);
  }

  @Delete('reports/:id')
  @RequirePermission({ forums: ['delete'] })
  removeReport(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moderationService.removeReport(id, session);
  }
}
