import { Module } from '@nestjs/common';
import { CoursesService } from './courses.service';
import { CoursesController } from './courses.controller';
import { AnnouncementsModule } from './announcements/announcements.module';
import { CourseReviewModule } from './course-review/course-review.module';
import { ReviewsModule } from './reviews/reviews.module';
import { SectionsModule } from './sections/sections.module';
import { ResourcesModule } from './resources/resources.module';
import { InstructorProfilesModule } from '../users/instructor-profiles/instructor-profiles.module';

@Module({
  imports: [
    AnnouncementsModule,
    CourseReviewModule,
    ReviewsModule,
    SectionsModule,
    ResourcesModule,
    InstructorProfilesModule,
  ],
  providers: [CoursesService],
  controllers: [CoursesController],
  exports: [CoursesService, CourseReviewModule],
})
export class CoursesModule {}
