import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DOCUMENT_UPLOAD_OPTIONS } from '@utils/upload.util';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import {
  DOCUMENT_TYPE_SPECS,
  GENDERS,
  QUALIFICATIONS,
  SKILLS,
  SUBJECTS,
  TEACHING_LANGUAGES,
  TEACHING_LEVELS,
  TEACHING_MODES,
  TIME_COMMITMENTS,
  TIME_SLOTS,
} from './onboarding-fields';
import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { InstructorOnboardingService } from './instructor-onboarding.service';

@ApiExcludeController()
@Controller('instructor-profiles')
export class InstructorProfilesController {
  constructor(
    private readonly onboardingService: InstructorOnboardingService,
  ) {}

  @Post('me')
  @UseInterceptors(FilesInterceptor('documents', 10, DOCUMENT_UPLOAD_OPTIONS))
  createMyProfile(
    @Body() dto: CreateProfileDto,
    @UploadedFiles() documents: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.onboardingService.createProfile(session, dto, documents);
  }

  @Get('options')
  getOnboardingOptions() {
    return {
      genders: GENDERS,
      teachingLevels: TEACHING_LEVELS,
      teachingLanguages: TEACHING_LANGUAGES,
      teachingModes: TEACHING_MODES,
      qualifications: QUALIFICATIONS,
      subjects: SUBJECTS,
      skills: SKILLS,
      timeSlots: TIME_SLOTS,
      timeCommitments: TIME_COMMITMENTS,
      documentTypes: DOCUMENT_TYPE_SPECS,
    };
  }

  @Get('me')
  getMyProfile(@Session() session: UserSession) {
    return this.onboardingService.getProfile(session);
  }

  @Patch('me')
  @UseInterceptors(FilesInterceptor('documents', 10, DOCUMENT_UPLOAD_OPTIONS))
  updateMyProfile(
    @Body() dto: UpdateProfileDto,
    @UploadedFiles() documents: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.onboardingService.updateProfile(session, dto, documents);
  }

  @Post('me/submit')
  submitMyProfile(@Session() session: UserSession) {
    return this.onboardingService.submitProfile(session);
  }
}
