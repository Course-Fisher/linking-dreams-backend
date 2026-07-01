import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Session,
} from '@nestjs/common';
import {
  MemberHasPermission,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { InstructorOnboardingService } from '../content/instructor-profiles/instructor-onboarding.service';
import { SplitNegotiationService } from '../content/instructor-profiles/split-negotiation.service';
import { ProfilesQueryDto } from '../content/instructor-profiles/dto/profiles-query.dto';
import { ReviewProfileDto } from '../content/instructor-profiles/dto/review-profile.dto';
import { ProposeSplitDto } from '../content/instructor-profiles/dto/propose-split.dto';
import { RespondSplitDto } from '../content/instructor-profiles/dto/respond-split.dto';

@Controller('admin/instructor/onboarding')
export class AdminInstructorController {
  constructor(
    private readonly onboardingService: InstructorOnboardingService,
    private readonly splitNegotiationService: SplitNegotiationService,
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

  @Get('profiles/:id/split-offers')
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  getSplitOffers(@Param('id', ParseIntPipe) id: number) {
    return this.splitNegotiationService.getThread(id);
  }

  @Post('profiles/:id/split-offers')
  @MemberHasPermission({ permissions: { instructors: ['update'] } })
  proposeSplitOffer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ProposeSplitDto,
    @Session() session: UserSession,
  ) {
    return this.splitNegotiationService.proposeOrCounter(
      id,
      'admin',
      dto.percentage,
      session.user.id,
    );
  }

  @Patch('profiles/:id/split-offers/:offerId')
  @MemberHasPermission({ permissions: { instructors: ['update'] } })
  respondSplitOffer(
    @Param('offerId', ParseIntPipe) offerId: number,
    @Body() dto: RespondSplitDto,
    @Session() session: UserSession,
  ) {
    return this.splitNegotiationService.respond(
      offerId,
      dto.action,
      session.user.id,
    );
  }
}
