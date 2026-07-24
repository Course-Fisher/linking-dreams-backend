import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Session,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  MemberHasPermission,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { AuthorizationService } from '@shared/authorization.service';
import { ResubmitDto, ReviewMessageDto } from './dto/review-message.dto';
import { InstructorReviewService } from './instructor-review.service';

@ApiExcludeController()
@Controller('instructor-review')
export class InstructorReviewController {
  constructor(
    private readonly reviewService: InstructorReviewService,
    private readonly authorization: AuthorizationService,
  ) {}

  @Get('mine')
  listMine(@Session() session: UserSession) {
    return this.reviewService.listOwnThread(session.user.id);
  }

  @Post('mine/messages')
  postMine(@Session() session: UserSession, @Body() dto: ReviewMessageDto) {
    return this.reviewService.postOwnMessage(
      session.user.id,
      dto.message,
      dto.scope ?? 'profile',
    );
  }

  @Post('mine/resubmit')
  resubmit(@Session() session: UserSession, @Body() dto: ResubmitDto) {
    return this.reviewService.resubmit(session.user.id, dto.message ?? null);
  }

  @Get(':profileId')
  @MemberHasPermission({ permissions: { instructors: ['read'] } })
  async list(
    @Param('profileId', ParseIntPipe) profileId: number,
    @Session() session: UserSession,
  ) {
    await this.reviewService.assertCanRead(
      profileId,
      session.user.id,
      this.authorization.isAdmin(session),
    );
    return this.reviewService.listThread(profileId);
  }

  @Post(':profileId/messages')
  @MemberHasPermission({ permissions: { instructors: ['update'] } })
  async post(
    @Param('profileId', ParseIntPipe) profileId: number,
    @Session() session: UserSession,
    @Body() dto: ReviewMessageDto,
  ) {
    await this.reviewService.assertProfile(profileId);
    return this.reviewService.postAdminMessage(
      profileId,
      session.user.id,
      dto.message,
      dto.scope ?? 'profile',
    );
  }
}
