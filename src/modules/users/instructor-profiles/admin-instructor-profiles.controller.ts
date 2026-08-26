import {
  Body,
  Controller,
  Get,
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

import { ProfilesQueryDto } from './dto/profiles-query.dto';
import { ReviewProfileDto } from './dto/review-profile.dto';
import { InstructorOnboardingService } from './instructor-onboarding.service';

@ApiExcludeController()
@Controller('admin/instructor-profiles')
export class AdminInstructorProfilesController {
  constructor(
    private readonly onboardingService: InstructorOnboardingService,
  ) {}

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
