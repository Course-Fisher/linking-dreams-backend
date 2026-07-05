import { Module } from '@nestjs/common';

import { AnnouncementsModule } from '../courses/announcements/announcements.module';
import { BannersModule } from '../platform/banners/banners.module';
import { CoursesModule } from '../courses/courses.module';
import { EnrollmentsModule } from '../commerce/enrollments/enrollments.module';
import { LessonsModule } from '../courses/lessons/lessons.module';
import { ResourcesModule } from '../courses/resources/resources.module';
import { ReviewsModule } from '../courses/reviews/reviews.module';
import { SectionsModule } from '../courses/sections/sections.module';
import { StudentsModule } from '../users/students/students.module';
import { TransactionsModule } from '../commerce/transactions/transactions.module';
import { WishlistsModule } from '../courses/wishlists/wishlists.module';
import { AdminAnalyticsModule } from '../platform/admin-analytics/admin-analytics.module';
import { InstructorProfilesModule } from '../users/instructor-profiles/instructor-profiles.module';
import { CouponsModule } from '../commerce/coupons/coupons.module';
import { RefundsModule } from '../commerce/refunds/refunds.module';
import { FinanceModule } from '../commerce/finance/finance.module';
import { SettingsModule } from '../platform/settings/settings.module';

import { AdminController } from './dashboard/admin.controller';
import { AdminSettingsController } from './platform/admin-settings.controller';
import { AdminCouponsController } from './commerce/admin-coupons.controller';
import { AdminRefundsController } from './commerce/admin-refunds.controller';
import { AdminFinanceController } from './commerce/admin-finance.controller';
import { AdminBannersController } from './platform/admin-banners.controller';
import { AdminEnrollmentsController } from './commerce/admin-enrollments.controller';
import { AdminStudentsController } from './users/admin-students.controller';
import { AdminTransactionsController } from './commerce/admin-transactions.controller';
import { AdminInstructorController } from './users/admin-instructor.controller';
import { AdminCoursesController } from './courses/admin-courses.controller';
import { AdminSectionsController } from './courses/admin-sections.controller';
import { AdminLessonsController } from './courses/admin-lessons.controller';
import { AdminAnnouncementsController } from './courses/admin-announcements.controller';
import { AdminReviewsController } from './reviews/admin-reviews.controller';
import { AdminResourcesController } from './platform/admin-resources.controller';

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
