import { Module } from '@nestjs/common';
import { CoursesService } from './courses.service';
import { CoursesController } from './courses.controller';
import { AnnouncementsModule } from './announcements/announcements.module';
import { CourseReviewModule } from './course-review/course-review.module';
import { ReviewsModule } from './reviews/reviews.module';
import { SectionsModule } from './sections/sections.module';
import { ResourcesModule } from './resources/resources.module';

@Module({
  imports: [
    AnnouncementsModule,
    CourseReviewModule,
    ReviewsModule,
    SectionsModule,
    ResourcesModule,
  ],
  providers: [CoursesService],
  controllers: [CoursesController],
  exports: [CoursesService, CourseReviewModule],
})
export class CoursesModule {}
