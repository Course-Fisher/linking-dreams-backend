import { Module } from '@nestjs/common';
import { CoursesService } from './courses.service';
import { CoursesController } from './courses.controller';
import { EnrollmentsModule } from '../enrollments/enrollments.module';
import { AnnouncementsModule } from './announcements/announcements.module';
import { ReviewsModule } from './reviews/reviews.module';
import { SectionsModule } from './sections/sections.module';
import { StudentsModule } from '../students/students.module';
import { ResourcesModule } from './resources/resources.module';
import { WishlistsModule } from '../wishlists/wishlists.module';

@Module({
  imports: [
    EnrollmentsModule,
    AnnouncementsModule,
    ReviewsModule,
    SectionsModule,
    StudentsModule,
    ResourcesModule,
    WishlistsModule,
  ],
  providers: [CoursesService],
  controllers: [CoursesController],
  exports: [CoursesService],
})
export class CoursesModule {}
