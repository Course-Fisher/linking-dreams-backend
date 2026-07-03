import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import {
  PaginationQueryDto,
  SearchQueryDto,
} from '../../common/dto/pagination.dto';
import { AttendanceService } from '../content/attendance/attendance.service';
import { CreateResourceDto } from '../content/courses/resources/dto/create-resource.dto';
import { ResourcesService } from '../content/courses/resources/resources.service';
import { CreatePerformanceRecordDto } from '../content/students/dto/create-performance-record.dto';
import { PerformanceRecordsService } from '../content/students/performance-records.service';
import { StudentsService } from '../content/students/students.service';

@Controller('instructor/students')
export class InstructorStudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly attendanceService: AttendanceService,
    private readonly resourcesService: ResourcesService,
    private readonly performanceRecordsService: PerformanceRecordsService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  findAll(@Session() session: UserSession, @Query() query: SearchQueryDto) {
    return this.studentsService.findAllForInstructor(session, query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getStudentDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.studentsService.getStudentDetail(id, session);
  }

  @Get(':id/activity')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getStudentActivity(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.studentsService.getStudentActivity(id, session, query);
  }

  @Get(':id/attendance-summary')
  @MemberHasPermission({ permissions: { students: ['read'] } })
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
  @MemberHasPermission({ permissions: { students: ['read'] } })
  listStudentResources(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query('courseId', ParseIntPipe) courseId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.resourcesService.findForStudent(courseId, id, session, {
      page: query.page ?? 1,
      limit: query.limit,
    });
  }

  @Post(':id/resources')
  @MemberHasPermission({ permissions: { courses: ['create'] } })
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

  @Get(':id/performance-report')
  @MemberHasPermission({ permissions: { students: ['read'] } })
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
  @MemberHasPermission({ permissions: { students: ['read'] } })
  recordPerformance(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CreatePerformanceRecordDto,
  ) {
    return this.performanceRecordsService.create(id, dto, session);
  }
}
