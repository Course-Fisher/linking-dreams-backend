import { Module } from '@nestjs/common';

import { AnnouncementsModule } from '@modules/courses/announcements/announcements.module';
import { BannersModule } from '@modules/platform/banners/banners.module';
import { CoursesModule } from '@modules/courses/courses.module';
import { EnrollmentsModule } from '@modules/commerce/enrollments/enrollments.module';
import { LessonsModule } from '@modules/courses/lessons/lessons.module';
import { ResourcesModule } from '@modules/courses/resources/resources.module';
import { ReviewsModule } from '@modules/courses/reviews/reviews.module';
import { SectionsModule } from '@modules/courses/sections/sections.module';
import { StudentsModule } from '@modules/users/students/students.module';
import { TransactionsModule } from '@modules/commerce/transactions/transactions.module';
import { WishlistsModule } from '@modules/courses/wishlists/wishlists.module';
import { AdminAnalyticsModule } from '@modules/platform/admin-analytics/admin-analytics.module';
import { InstructorProfilesModule } from '@modules/users/instructor-profiles/instructor-profiles.module';
import { CouponsModule } from '@modules/commerce/coupons/coupons.module';
import { RefundsModule } from '@modules/commerce/refunds/refunds.module';
import { FinanceModule } from '@modules/commerce/finance/finance.module';
import { SettingsModule } from '@modules/platform/settings/settings.module';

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
