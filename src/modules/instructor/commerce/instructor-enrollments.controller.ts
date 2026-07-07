import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { EnrollmentsQueryDto } from '@modules/commerce/enrollments/dto/enrollments-query.dto';

@Controller('instructor/enrollments')
export class InstructorEnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  findAll(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    return this.enrollmentsService.findAllForInstructor(session, {
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.findOneForInstructor(id, session);
  }
}
