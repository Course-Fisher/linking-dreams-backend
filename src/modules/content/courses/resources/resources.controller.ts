import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { ResourceSubmissionsService } from './resource-submissions.service';
import { ResourcesService } from './resources.service';

@Controller('resources')
export class ResourcesController {
  constructor(
    private readonly resourcesService: ResourcesService,
    private readonly submissionsService: ResourceSubmissionsService,
  ) {}

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.resourcesService.findOneForStudent(id, session);
  }

  @Post(':id/submissions')
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitAssignmentDto,
    @Session() session: UserSession,
  ) {
    return this.submissionsService.submit(id, session.user.id, dto);
  }
}
