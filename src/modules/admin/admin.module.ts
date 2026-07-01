import { Module } from '@nestjs/common';

import { AnnouncementsModule } from '../content/courses/announcements/announcements.module';
import { BannersModule } from '../content/banners/banners.module';
import { CoursesModule } from '../content/courses/courses.module';
import { EnrollmentsModule } from '../content/enrollments/enrollments.module';
import { LessonsModule } from '../content/courses/lessons/lessons.module';
import { ResourcesModule } from '../content/courses/resources/resources.module';
import { ReviewsModule } from '../content/courses/reviews/reviews.module';
import { SectionsModule } from '../content/courses/sections/sections.module';
import { StudentsModule } from '../content/students/students.module';
import { TransactionsModule } from '../content/transactions/transactions.module';
import { WishlistsModule } from '../content/wishlists/wishlists.module';
import { AdminAnalyticsModule } from '../content/admin-analytics/admin-analytics.module';
import { InstructorProfilesModule } from '../content/instructor-profiles/instructor-profiles.module';
import { CouponsModule } from '../content/coupons/coupons.module';
import { RefundsModule } from '../content/refunds/refunds.module';
import { FinanceModule } from '../content/finance/finance.module';
import { SettingsModule } from '../content/settings/settings.module';

import { AdminController } from './admin.controller';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminCouponsController } from './admin-coupons.controller';
import { AdminRefundsController } from './admin-refunds.controller';
import { AdminFinanceController } from './admin-finance.controller';
import { AdminBannersController } from './admin-banners.controller';
import { AdminEnrollmentsController } from './admin-enrollments.controller';
import { AdminStudentsController } from './admin-students.controller';
import { AdminTransactionsController } from './admin-transactions.controller';
import { AdminInstructorController } from './admin-instructor.controller';
import { AdminCoursesController } from './admin-courses.controller';
import { AdminSectionsController } from './admin-sections.controller';
import { AdminLessonsController } from './admin-lessons.controller';
import { AdminAnnouncementsController } from './admin-announcements.controller';
import { AdminReviewsController } from './admin-reviews.controller';
import { AdminResourcesController } from './admin-resources.controller';

@Module({
  imports: [
    BannersModule,
    CoursesModule,
    SectionsModule,
    LessonsModule,
    AnnouncementsModule,
    ReviewsModule,
    ResourcesModule,
    EnrollmentsModule,
    StudentsModule,
    TransactionsModule,
    WishlistsModule,
    AdminAnalyticsModule,
    InstructorProfilesModule,
    CouponsModule,
    RefundsModule,
    FinanceModule,
    SettingsModule,
  ],
  controllers: [
    AdminController,
    AdminSettingsController,
    AdminBannersController,
    AdminEnrollmentsController,
    AdminStudentsController,
    AdminTransactionsController,
    AdminInstructorController,
    AdminCoursesController,
    AdminSectionsController,
    AdminLessonsController,
    AdminAnnouncementsController,
    AdminReviewsController,
    AdminResourcesController,
    AdminCouponsController,
    AdminRefundsController,
    AdminFinanceController,
  ],
  providers: [],
  exports: [],
})
export class AdminModule {}
