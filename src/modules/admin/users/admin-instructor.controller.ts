import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';

import { InstructorOnboardingService } from '@modules/users/instructor-profiles/instructor-onboarding.service';
import { ProfilesQueryDto } from '@modules/users/instructor-profiles/dto/profiles-query.dto';
import { ReviewProfileDto } from '@modules/users/instructor-profiles/dto/review-profile.dto';

@Controller('admin/instructor/onboarding')
export class AdminInstructorController {
  constructor(
    private readonly onboardingService: InstructorOnboardingService,
  ) {}

  @Get('profiles')
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  getProfiles(@Query() query: ProfilesQueryDto) {
    return this.onboardingService.getProfilesForAdmin(query);
  }

  @Get('profiles/:id')
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  getProfileById(@Param('id', ParseIntPipe) id: number) {
    return this.onboardingService.getProfileById(id);
  }

  @Patch('profiles/:id/review')
  @MemberHasPermission({ permissions: { instructors: ['update'] } })
  reviewProfile(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewProfileDto,
  ) {
    return this.onboardingService.reviewProfile(id, dto);
  }
}
