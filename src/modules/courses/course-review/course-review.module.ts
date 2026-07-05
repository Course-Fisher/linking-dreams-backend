import { Module } from '@nestjs/common';
import { CourseReviewService } from './course-review.service';

@Module({
  providers: [CourseReviewService],
  exports: [CourseReviewService],
})
export class CourseReviewModule {}
