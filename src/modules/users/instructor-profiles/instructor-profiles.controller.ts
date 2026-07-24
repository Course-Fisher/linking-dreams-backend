import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { CreateProfileDto } from './dto/create-profile.dto';
import { ProfilesQueryDto } from './dto/profiles-query.dto';
import { ReviewProfileDto } from './dto/review-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { InstructorOnboardingService } from './instructor-onboarding.service';

@ApiExcludeController()
@Controller('instructor-profiles')
export class InstructorProfilesController {
  constructor(
    private readonly onboardingService: InstructorOnboardingService,
  ) {}

  @Post('me')
  @UseInterceptors(FilesInterceptor('documents', 10))
  createMyProfile(
    @Body() dto: CreateProfileDto,
    @UploadedFiles() documents: Express.Multer.File[],
    @Session() session: UserSession,
  ) {
    return this.onboardingService.createProfile(session, dto, documents);
  }

  @Get('me')
  getMyProfile(@Session() session: UserSession) {
    return this.onboardingService.getProfile(session);
  }

  @Patch('me')
  @UseInterceptors(FilesInterceptor('documents', 10))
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

  @Get()
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  getProfiles(@Query() query: ProfilesQueryDto) {
    return this.onboardingService.getProfilesForAdmin(query);
  }

  @Get(':id')
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  getProfileById(@Param('id', ParseIntPipe) id: number) {
    return this.onboardingService.getProfileById(id);
  }

  @Patch(':id/review')
  @MemberHasPermission({ permissions: { instructors: ['update'] } })
  reviewProfile(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewProfileDto,
    @Session() session: UserSession,
  ) {
    return this.onboardingService.reviewProfile(id, dto, session.user.id);
  }
}
