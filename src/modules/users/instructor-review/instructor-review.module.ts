import { Module } from '@nestjs/common';
import { AuthorizationService } from '@shared/authorization.service';
import { AdminInstructorReviewController } from './admin-instructor-review.controller';
import { InstructorReviewController } from './instructor-review.controller';
import { InstructorReviewService } from './instructor-review.service';

@Module({
  controllers: [InstructorReviewController, AdminInstructorReviewController],
  providers: [InstructorReviewService, AuthorizationService],
  exports: [InstructorReviewService],
})
export class InstructorReviewModule {}
