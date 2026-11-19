import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
import { ApiExcludeController } from '@nestjs/swagger';

import { MemberScopeService } from '@shared/member-scope.service';
import { ENROLLMENT_EXPORT_COLUMNS, toCsv } from '../finance/finance-csv.util';
import { EnrollmentsService } from './enrollments.service';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { EnrollmentsQueryDto } from './dto/enrollments-query.dto';

@ApiExcludeController()
@Controller('admin/enrollments')
export class AdminEnrollmentsController {
  constructor(
    private readonly enrollmentsService: EnrollmentsService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { enrollments: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    return this.enrollmentsService.findAllForAdmin({
      scopedCourseIds: this.memberScope.courseIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
      studentId: query.studentId,
      status: query.status,
      courseId: query.courseId,
      categoryId: query.categoryId,
      instructorId: query.instructorId,
      trial: query.trial,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Get('export')
  @MemberHasPermission({ permissions: { enrollments: ['read'] } })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="enrollments.csv"')
  async exportCsv(
    @Session() session: UserSession,
    @Query() query: EnrollmentsQueryDto,
  ) {
    const rows = await this.enrollmentsService.exportForAdmin({
      scopedCourseIds: this.memberScope.courseIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
      studentId: query.studentId,
      status: query.status,
      courseId: query.courseId,
      categoryId: query.categoryId,
      instructorId: query.instructorId,
      trial: query.trial,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    return `\uFEFF${toCsv(rows, ENROLLMENT_EXPORT_COLUMNS)}`;
  }

  @Get(':id/timeline')
  @MemberHasPermission({ permissions: { enrollments: ['read'] } })
  async getTimeline(@Param('id', ParseIntPipe) id: number) {
    return this.enrollmentsService.getEnrollmentTimeline(id);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { enrollments: ['read'] } })
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.enrollmentsService.findOneForAdmin(id);
  }

  @Patch(':id')
  @MemberHasPermission({ permissions: { enrollments: ['update'] } })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, session);
  }

  @Delete(':id')
  @MemberHasPermission({ permissions: { enrollments: ['delete'] } })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.enrollmentsService.remove(id, session);
  }
}
