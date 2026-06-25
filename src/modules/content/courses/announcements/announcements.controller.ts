import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';

import { AnnouncementsService } from './announcements.service';
import { AnnouncementsQueryDto } from './dto/announcements-query.dto';

@Controller('courses/:courseId/announcements')
@UseGuards(AuthGuard)
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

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
  findOne(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.announcementsService.findOneForStudent(id, courseId);
  }
}
