import { Body, Controller, Get, Patch } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

import { StudentsService } from './students.service';
import { UpdateStudentProfileDto } from './dto/update-student-profile.dto';

@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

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
}
