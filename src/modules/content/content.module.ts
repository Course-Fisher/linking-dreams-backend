import { Module } from '@nestjs/common';
import { CoursesModule } from './courses/courses.module';
import { SectionsModule } from './courses/sections/sections.module';
import { LessonsModule } from './courses/lessons/lessons.module';
import { AnnouncementsModule } from './courses/announcements/announcements.module';
import { ReviewsModule } from './courses/reviews/reviews.module';
import { WishlistsModule } from './wishlists/wishlists.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { TransactionsModule } from './transactions/transactions.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StudentsModule } from './students/students.module';
import { CategoriesModule } from './categories/categories.module';
import { BannersModule } from './banners/banners.module';

@Module({
  imports: [
    CategoriesModule,
    CoursesModule,
    SectionsModule,
    LessonsModule,
    AnnouncementsModule,
    ReviewsModule,
    WishlistsModule,
    EnrollmentsModule,
    TransactionsModule,
    NotificationsModule,
    StudentsModule,
    BannersModule,
  ],
})
export class ContentModule {}
