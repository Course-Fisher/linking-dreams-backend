import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { EnrollmentsService } from './enrollments.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { CreateEnrollmentIntentDto } from './dto/create-enrollment-intent.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post('intent')
  async createIntent(
    @Body() dto: CreateEnrollmentIntentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.createIntent(dto, session);
  }

  @Post()
  async create(
    @Body() createEnrollmentDto: CreateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.create(createEnrollmentDto, session);
  }

  @Get('history')
  async findMyEnrollments(
    @Session() session: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.enrollmentsService.findAllForStudent(session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('course/:courseId')
  async findMyForCourse(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.getMyEnrollmentForCourse(courseId, session);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.findOneForStudent(id, session);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, session);
  }
}
