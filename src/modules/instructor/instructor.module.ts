import { Module } from '@nestjs/common';

import { AnnouncementsModule } from '../courses/announcements/announcements.module';
import { AttendanceModule } from '../learning/attendance/attendance.module';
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
import { DocumentsModule } from '../learning/documents/documents.module';
import { InstructorProfilesModule } from '../users/instructor-profiles/instructor-profiles.module';
import { InstructorAnalyticsModule } from '../users/instructor-analytics/instructor-analytics.module';
import { CouponsModule } from '../commerce/coupons/coupons.module';
import { RefundsModule } from '../commerce/refunds/refunds.module';
import { FinanceModule } from '../commerce/finance/finance.module';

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
    DocumentsModule,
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
