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
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthGuard, MemberHasPermission } from '@thallesp/nestjs-better-auth';

import { AnnouncementsService } from './announcements.service';
import { InstructorContextService } from '../../../../common/shared/instructor-context.service';
import { AuthorizationService } from '../../common/authorization.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { AnnouncementsQueryDto } from './dto/announcements-query.dto';

@Controller('courses/:courseId/announcements')
@UseGuards(AuthGuard)
export class AnnouncementsController {
  constructor(
    private readonly announcementsService: AnnouncementsService,
    private readonly instructorContext: InstructorContextService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  @Post()
  @MemberHasPermission({ permissions: { announcements: ['create'] } })
  create(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() createDto: CreateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.create(courseId, createDto, session);
  }

  @Get()
  findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: AnnouncementsQueryDto,
  ) {
    return this.announcementsService.findAllByCourse(courseId, {
      type: query.type,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  async findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session))
      return this.announcementsService.findOneForAdmin(id, courseId);
    if (await this.instructorContext.tryResolveInstructorId(session))
      return this.announcementsService.findOneForInstructor(
        id,
        courseId,
        session,
      );
    return this.announcementsService.findOneForStudent(id, courseId);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { announcements: ['update'] } })
  update(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateAnnouncementDto,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.update(id, courseId, updateDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { announcements: ['delete'] } })
  remove(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.announcementsService.remove(id, courseId, session);
  }
}
