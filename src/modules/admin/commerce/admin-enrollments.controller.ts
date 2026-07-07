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
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { EnrollmentsService } from '@modules/commerce/enrollments/enrollments.service';
import { EnrollmentsQueryDto } from '@modules/commerce/enrollments/dto/enrollments-query.dto';
import { UpdateEnrollmentDto } from '@modules/commerce/enrollments/dto/update-enrollment.dto';

@Controller('admin/enrollments')
export class AdminEnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  findAll(@Query() query: EnrollmentsQueryDto) {
    return this.enrollmentsService.findAllForAdmin({
      studentId: query.studentId,
      status: query.status,
      courseId: query.courseId,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.enrollmentsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { students: ['update'] } })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { students: ['delete'] } })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.enrollmentsService.remove(id);
  }
}
