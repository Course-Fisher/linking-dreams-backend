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
import { AdminAnnouncementsController } from './admin-announcements.controller';
import { AdminCoursesController } from './admin-courses.controller';
import { AdminLessonsController } from './admin-lessons.controller';
import { AdminResourcesController } from './admin-resources.controller';
import { AdminReviewsController } from './admin-reviews.controller';
import { AdminSectionsController } from './admin-sections.controller';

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
    AdminCoursesController,
    AdminSectionsController,
    AdminLessonsController,
    AdminAnnouncementsController,
    AdminReviewsController,
    AdminResourcesController,
  ],
})
export class AdminCoursesModule {}
