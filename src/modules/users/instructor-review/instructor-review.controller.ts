import { Body, Controller, Get, Post, Session } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { type UserSession } from '@thallesp/nestjs-better-auth';
import { ResubmitDto, ReviewMessageDto } from './dto/review-message.dto';
import { InstructorReviewService } from './instructor-review.service';

@ApiExcludeController()
@Controller('instructor-review')
export class InstructorReviewController {
  constructor(private readonly reviewService: InstructorReviewService) {}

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
}
