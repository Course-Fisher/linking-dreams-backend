import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { AuthorizationService } from '@shared/authorization.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { PaginationQueryDto } from '@dto/pagination.dto';
import { IMAGE_UPLOAD_OPTIONS } from '@utils/upload.util';
import { StudentsQueryDto } from './dto/students-query.dto';
import { AttendanceService } from '@modules/learning/attendance/attendance.service';
import { CreateResourceDto } from '@modules/courses/resources/dto/create-resource.dto';
import { ResourcesService } from '@modules/courses/resources/resources.service';
import { CreatePerformanceRecordDto } from './dto/create-performance-record.dto';
import { SetStudentPreferencesDto } from './dto/set-student-preferences.dto';
import { UpdateStudentProfileDto } from './dto/update-student-profile.dto';
import { PerformanceRecordsService } from './performance-records.service';
import { StudentsService } from './students.service';

@ApiTags('Students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly attendanceService: AttendanceService,
    private readonly resourcesService: ResourcesService,
    private readonly performanceRecordsService: PerformanceRecordsService,
    private readonly authorizationService: AuthorizationService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Get('me')
  getMyProfile(@Session() session: UserSession) {
    return this.studentsService.getMyProfile(session);
  }

  @Patch('me')
  updateMyProfile(
    @Body() dto: UpdateStudentProfileDto,
    @Session() session: UserSession,
  ) {
    return this.studentsService.updateMyProfile(dto, session);
  }

  @Post('me/avatar')
  @UseInterceptors(FileInterceptor('file', IMAGE_UPLOAD_OPTIONS))
  updateMyAvatar(
    @UploadedFile() file: Express.Multer.File,
    @Session() session: UserSession,
  ) {
    return this.studentsService.updateMyAvatar(file, session);
  }

  @Get('me/preferences')
  getMyPreferences(@Session() session: UserSession) {
    return this.studentsService.getMyPreferences(session);
  }

  @Put('me/preferences')
  setMyPreferences(
    @Body() dto: SetStudentPreferencesDto,
    @Session() session: UserSession,
  ) {
    return this.studentsService.setMyPreferences(dto, session);
  }

  @ApiExcludeEndpoint()
  @Get()
  @MemberHasPermission({ permissions: { students: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: StudentsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.studentsService.findAllForAdmin({
        ...query,
        scopedStudentIds: this.memberScope.studentIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
    }
    return this.studentsService.findAllForInstructor(session, query);
  }

  @ApiExcludeEndpoint()
  @Get(':id')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getStudentDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.studentsService.getStudentDetail(id, session);
  }

  @ApiExcludeEndpoint()
  @Get(':id/activity')
  @MemberHasPermission({ permissions: { students: ['read'] } })
  getStudentActivity(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.studentsService.getStudentActivity(id, session, query);
  }

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
  @Get(':id/resources')
  @MemberHasPermission({ permissions: { students: ['read'] } })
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

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
  @Get(':id/assignment-submissions')
  @MemberHasPermission({ permissions: { students: ['read'] } })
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

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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
