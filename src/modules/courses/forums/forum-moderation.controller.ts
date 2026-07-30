import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeController, ApiTags } from '@nestjs/swagger';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { HideContentDto } from './dto/hide-content.dto';
import { ModerateThreadDto } from './dto/moderate-thread.dto';
import { ReportsQueryDto } from './dto/reports-query.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { ForumModerationService } from './forum-moderation.service';

@ApiTags('Course forums, moderation')
@ApiBearerAuth()
@ApiExcludeController()
@Controller('forum')
export class ForumModerationController {
  constructor(private readonly moderationService: ForumModerationService) {}

  @Patch('threads/:id/moderation')
  @MemberHasPermission({ permissions: { forums: ['update'] } })
  moderateThread(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ModerateThreadDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.moderateThread(id, dto, session);
  }

  @Patch('threads/:id/hide')
  @MemberHasPermission({ permissions: { forums: ['update'] } })
  hideThread(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: HideContentDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.hideThread(id, dto, session);
  }

  @Patch('posts/:id/hide')
  @MemberHasPermission({ permissions: { forums: ['update'] } })
  hidePost(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: HideContentDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.hidePost(id, dto, session);
  }

  @Get('reports')
  @MemberHasPermission({ permissions: { forums: ['read'] } })
  findReports(
    @Query() query: ReportsQueryDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.findReports(query, session);
  }

  @Patch('reports/:id')
  @MemberHasPermission({ permissions: { forums: ['update'] } })
  resolveReport(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveReportDto,
    @Session() session: UserSession,
  ) {
    return this.moderationService.resolveReport(id, dto, session);
  }

  @Delete('reports/:id')
  @MemberHasPermission({ permissions: { forums: ['delete'] } })
  removeReport(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.moderationService.removeReport(id, session);
  }
}
