import { Module } from '@nestjs/common';

import { AnnouncementsModule } from '../../content/courses/announcements/announcements.module';
import { CoursesModule } from '../../content/courses/courses.module';
import { LessonsModule } from '../../content/courses/lessons/lessons.module';
import { ResourcesModule } from '../../content/courses/resources/resources.module';
import { ReviewsModule } from '../../content/courses/reviews/reviews.module';
import { SectionsModule } from '../../content/courses/sections/sections.module';
import { EnrollmentsModule } from '../../content/enrollments/enrollments.module';
import { StudentsModule } from '../../content/students/students.module';
import { WishlistsModule } from '../../content/wishlists/wishlists.module';
import { InstructorAnnouncementsController } from './instructor-announcements.controller';
import { InstructorCoursesController } from './instructor-courses.controller';
import { InstructorLessonsController } from './instructor-lessons.controller';
import { InstructorResourcesController } from './instructor-resources.controller';
import { InstructorReviewsController } from './instructor-reviews.controller';
import { InstructorSectionsController } from './instructor-sections.controller';

@Module({
  imports: [
    CoursesModule,
    SectionsModule,
    LessonsModule,
    AnnouncementsModule,
    ReviewsModule,
    ResourcesModule,
    EnrollmentsModule,
    StudentsModule,
    WishlistsModule,
  ],
  controllers: [
    InstructorCoursesController,
    InstructorSectionsController,
    InstructorLessonsController,
    InstructorAnnouncementsController,
    InstructorReviewsController,
    InstructorResourcesController,
  ],
})
export class InstructorCoursesModule {}
