import { Module } from '@nestjs/common';

import { AnnouncementsModule } from '@modules/courses/announcements/announcements.module';
import { AttendanceModule } from '@modules/learning/attendance/attendance.module';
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
import { InstructorDocumentsModule } from '@modules/users/instructor-documents/instructor-documents.module';
import { InstructorProfilesModule } from '@modules/users/instructor-profiles/instructor-profiles.module';
import { InstructorAnalyticsModule } from '@modules/users/instructor-analytics/instructor-analytics.module';
import { CouponsModule } from '@modules/commerce/coupons/coupons.module';
import { RefundsModule } from '@modules/commerce/refunds/refunds.module';
import { FinanceModule } from '@modules/commerce/finance/finance.module';

import { InstructorController } from './instructor.controller';
import { InstructorCouponsController } from './commerce/instructor-coupons.controller';
import { InstructorRefundsController } from './commerce/instructor-refunds.controller';
import { InstructorFinanceController } from './commerce/instructor-finance.controller';
import { InstructorBannersController } from './platform/instructor-banners.controller';
import { InstructorCoursesController } from './courses/instructor-courses.controller';
import { InstructorSectionsController } from './courses/instructor-sections.controller';
import { InstructorLessonsController } from './courses/instructor-lessons.controller';
import { InstructorAnnouncementsController } from './courses/instructor-announcements.controller';
import { InstructorReviewsController } from './reviews/instructor-reviews.controller';
import { InstructorResourcesController } from './courses/instructor-resources.controller';
import { InstructorSectionResourcesController } from './courses/instructor-section-resources.controller';
import { InstructorLessonResourcesController } from './courses/instructor-lesson-resources.controller';
import { InstructorEnrollmentsController } from './commerce/instructor-enrollments.controller';
import { InstructorStudentsController } from './users/instructor-students.controller';
import { InstructorTransactionsController } from './commerce/instructor-transactions.controller';
import { InstructorDocumentsController } from './platform/instructor-documents.controller';
import { InstructorListener } from './instructor.listener';
import { InstructorOrganizationHook } from './instructor-organization.hook';

@Module({
  imports: [
    BannersModule,
    AttendanceModule,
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
    InstructorDocumentsModule,
    InstructorProfilesModule,
    InstructorAnalyticsModule,
    CouponsModule,
    RefundsModule,
    FinanceModule,
  ],
  controllers: [
    InstructorController,
    InstructorBannersController,
    InstructorCoursesController,
    InstructorSectionsController,
    InstructorLessonsController,
    InstructorAnnouncementsController,
    InstructorReviewsController,
    InstructorResourcesController,
    InstructorSectionResourcesController,
    InstructorLessonResourcesController,
    InstructorEnrollmentsController,
    InstructorStudentsController,
    InstructorTransactionsController,
    InstructorDocumentsController,
    InstructorCouponsController,
    InstructorRefundsController,
    InstructorFinanceController,
  ],
  providers: [InstructorListener, InstructorOrganizationHook],
  exports: [],
})
export class InstructorModule {}
