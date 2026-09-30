import { Module } from '@nestjs/common';
import { CoursesService } from './courses.service';
import { CoursesController } from './courses.controller';
import { AdminCoursesController } from './admin-courses.controller';
import { InstructorCoursesController } from './instructor-courses.controller';
import { AnnouncementsModule } from './announcements/announcements.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { CourseReviewModule } from './course-review/course-review.module';
import { ReviewsModule } from './reviews/reviews.module';
import { SectionsModule } from './sections/sections.module';
import { ResourcesModule } from './resources/resources.module';
import { WishlistsModule } from './wishlists/wishlists.module';
import { InstructorProfilesModule } from '../users/instructor-profiles/instructor-profiles.module';
import { EnrollmentsModule } from '../commerce/enrollments/enrollments.module';
import { StudentsModule } from '../users/students/students.module';
import { AttendanceModule } from '../learning/attendance/attendance.module';
import { ShowcaseModule } from './showcase/showcase.module';

@Module({
  imports: [
    AnnouncementsModule,
    CourseReviewModule,
    ReviewsModule,
    SectionsModule,
    ResourcesModule,
    AssignmentsModule,
    WishlistsModule,
    InstructorProfilesModule,
    EnrollmentsModule,
    StudentsModule,
    AttendanceModule,
    ShowcaseModule,
  ],
  providers: [CoursesService],
  controllers: [
    CoursesController,
    AdminCoursesController,
    InstructorCoursesController,
  ],
  exports: [CoursesService, CourseReviewModule],
})
export class CoursesModule {}
