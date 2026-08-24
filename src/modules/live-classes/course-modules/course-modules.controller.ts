import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CourseModulesService } from './course-modules.service';
import { RespondToOfferDto } from './dto/respond-to-offer.dto';

@ApiTags('Course Modules')
@ApiBearerAuth()
@Controller('courses/:courseId/modules')
export class CourseModulesController {
  constructor(private readonly courseModulesService: CourseModulesService) {}

  @Get()
  async findAll(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.findAllForStudent(courseId, session);
  }

  @Get('bundles')
  async findBundles(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.findBundlesForStudent(
      courseId,
      session.user.id,
    );
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.findOneForStudent(id, session);
  }

  @Post(':id/respond')
  async respond(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RespondToOfferDto,
    @Session() session: UserSession,
  ) {
    return this.courseModulesService.respondToOffer(id, session.user.id, dto);
  }
}
