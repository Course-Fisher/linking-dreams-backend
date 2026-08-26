import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { PermissionGuard } from '@shared/permission.guard';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { StudentsQueryDto } from './dto/students-query.dto';
import { AttendanceService } from '@modules/learning/attendance/attendance.service';
import { CreateResourceDto } from '@modules/courses/resources/dto/create-resource.dto';
import { ResourcesService } from '@modules/courses/resources/resources.service';
import { CreatePerformanceRecordDto } from './dto/create-performance-record.dto';
import { PerformanceRecordsService } from './performance-records.service';
import { StudentsService } from './students.service';

@ApiExcludeController()
@Controller('instructor/students')
@UseGuards(PermissionGuard)
export class InstructorStudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly attendanceService: AttendanceService,
    private readonly resourcesService: ResourcesService,
    private readonly performanceRecordsService: PerformanceRecordsService,
  ) {}

  @Get()
  @RequirePermission({ students: ['read'] })
  findAll(@Session() session: UserSession, @Query() query: StudentsQueryDto) {
    return this.studentsService.findAllForInstructor(session, query);
  }

  @Get(':id')
  @RequirePermission({ students: ['read'] })
  getStudentDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.studentsService.getStudentDetail(id, session);
  }

  @Get(':id/activity')
  @RequirePermission({ students: ['read'] })
  getStudentActivity(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.studentsService.getStudentActivity(id, session, query);
  }

  @Get(':id/attendance-summary')
  @RequirePermission({ students: ['read'] })
  getAttendanceSummary(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query('courseId', ParseIntPipe) courseId: number,
  ) {
    return this.attendanceService.getStudentAttendanceSummary(
      courseId,
      id,
      session,
    );
  }

  @Get(':id/resources')
  @RequirePermission({ students: ['read'] })
  listStudentResources(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query('courseId', ParseIntPipe) courseId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.resourcesService.findForUser(courseId, id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Post(':id/resources')
  @RequirePermission({ courses: ['create'] })
  createStudentResource(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateResourceDto,
  ) {
    return this.resourcesService.create(
      courseId,
      { ...dto, studentId: id },
      session,
    );
  }

  @Get(':id/assignment-submissions')
  @RequirePermission({ students: ['read'] })
  getAssignmentSubmissions(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query('courseId', ParseIntPipe) courseId: number,
  ) {
    return this.studentsService.getStudentAssignmentSubmissions(
      id,
      courseId,
      session,
    );
  }

  @Get(':id/performance-report')
  @RequirePermission({ students: ['read'] })
  getPerformanceReport(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query('courseId', ParseIntPipe) courseId: number,
  ) {
    return this.studentsService.getStudentPerformanceReport(
      id,
      courseId,
      session,
    );
  }

  @Post(':id/performance-records')
  @RequirePermission({ students: ['read'] })
  recordPerformance(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CreatePerformanceRecordDto,
  ) {
    return this.performanceRecordsService.create(id, dto, session);
  }
}
