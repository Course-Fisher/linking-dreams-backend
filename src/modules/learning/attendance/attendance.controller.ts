import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { PaginationQueryDto } from '@dto/pagination.dto';
import { AttendanceService } from './attendance.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { MarkAttendanceDto } from './dto/mark-attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller()
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @ApiExcludeEndpoint()
  @Post('courses/:courseId/sessions')
  createSession(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: CreateSessionDto,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.createSession(courseId, dto, session);
  }

  @Get('courses/:courseId/sessions')
  findSessions(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Query() query: PaginationQueryDto,
    @Query('scope') scope: string | undefined,
    @Query('sectionId', new ParseIntPipe({ optional: true }))
    sectionId: number | undefined,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.findSessionsForCourse(courseId, session, {
      page: query.page ?? 1,
      limit: query.limit,
      scope: scope === 'section' ? 'section' : 'course',
      sectionId,
    });
  }

  @Get('courses/:courseId/attendance/me')
  getMyAttendance(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.getMyAttendance(courseId, session);
  }

  @Post('courses/:courseId/check-in')
  checkIn(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.checkIn(courseId, session);
  }

  @Get('sessions/:id')
  findSession(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.findSession(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch('sessions/:id')
  updateSession(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSessionDto,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.updateSession(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Delete('sessions/:id')
  removeSession(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.removeSession(id, session);
  }

  @ApiExcludeEndpoint()
  @Get('sessions/:id/attendance')
  getRoster(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.getRoster(id, session);
  }

  @ApiExcludeEndpoint()
  @Put('sessions/:id/attendance')
  markAttendance(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MarkAttendanceDto,
    @Session() session: UserSession,
  ) {
    return this.attendanceService.markAttendance(id, dto, session);
  }
}
