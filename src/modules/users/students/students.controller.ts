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
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { PermissionGuard } from '@shared/permission.guard';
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
@UseGuards(PermissionGuard)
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
  @RequirePermission({ students: ['read'] })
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
  @RequirePermission({ students: ['read'] })
  getStudentDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.studentsService.getStudentDetail(id, session);
  }

  @ApiExcludeEndpoint()
  @Get(':id/activity')
  @RequirePermission({ students: ['read'] })
  getStudentActivity(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.studentsService.getStudentActivity(id, session, query);
  }

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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

  @ApiExcludeEndpoint()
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
