import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { IMAGE_UPLOAD_OPTIONS } from '@utils/upload.util';
import { SetStudentPreferencesDto } from './dto/set-student-preferences.dto';
import { UpdateStudentProfileDto } from './dto/update-student-profile.dto';
import { StudentsService } from './students.service';

@ApiTags('Students')
@ApiBearerAuth()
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

  @Post('me/avatar')
  @UseInterceptors(FileInterceptor('file', IMAGE_UPLOAD_OPTIONS))
  updateMyAvatar(
    @UploadedFile() file: Express.Multer.File,
    @Session() session: UserSession,
  ) {
    return this.studentsService.updateMyAvatar(file, session);
  }

  @Get('me/options')
  getProfileOptions() {
    return this.studentsService.getProfileOptions();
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

  @Post('me/preferences/skip')
  @HttpCode(200)
  skipPreferences(@Session() session: UserSession) {
    return this.studentsService.skipPreferences(session);
  }
}
