import { Module } from '@nestjs/common';
import { AuthorizationService } from '@shared/authorization.service';
import { InstructorReviewController } from './instructor-review.controller';
import { InstructorReviewService } from './instructor-review.service';

@Module({
  controllers: [InstructorReviewController],
  providers: [InstructorReviewService, AuthorizationService],
  exports: [InstructorReviewService],
})
export class InstructorReviewModule {}
