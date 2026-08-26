import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { EnrollmentsService } from './enrollments.service';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { EnrollmentsQueryDto } from './dto/enrollments-query.dto';

@ApiExcludeController()
@Controller('instructor/enrollments')
@UseGuards(PermissionGuard)
export class InstructorEnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Get()
  @RequirePermission({ enrollments: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    return this.enrollmentsService.findAllForInstructor(session, {
      status: query.status,
      courseId: query.courseId,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @RequirePermission({ enrollments: ['read'] })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.findOneForInstructor(id, session);
  }

  @Patch(':id')
  @RequirePermission({ enrollments: ['update'] })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, session);
  }
}
