import { Module } from '@nestjs/common';

import { AnnouncementsModule } from '../content/courses/announcements/announcements.module';
import { AttendanceModule } from '../content/attendance/attendance.module';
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
import { DocumentsModule } from '../content/documents/documents.module';
import { InstructorProfilesModule } from '../content/instructor-profiles/instructor-profiles.module';
import { InstructorAnalyticsModule } from '../content/instructor-analytics/instructor-analytics.module';
import { CouponsModule } from '../content/coupons/coupons.module';
import { RefundsModule } from '../content/refunds/refunds.module';
import { FinanceModule } from '../content/finance/finance.module';

import { InstructorController } from './instructor.controller';
import { InstructorCouponsController } from './instructor-coupons.controller';
import { InstructorRefundsController } from './instructor-refunds.controller';
import { InstructorFinanceController } from './instructor-finance.controller';
import { InstructorBannersController } from './instructor-banners.controller';
import { InstructorCoursesController } from './instructor-courses.controller';
import { InstructorSectionsController } from './instructor-sections.controller';
import { InstructorLessonsController } from './instructor-lessons.controller';
import { InstructorAnnouncementsController } from './instructor-announcements.controller';
import { InstructorReviewsController } from './instructor-reviews.controller';
import { InstructorResourcesController } from './instructor-resources.controller';
import { InstructorSectionResourcesController } from './instructor-section-resources.controller';
import { InstructorEnrollmentsController } from './instructor-enrollments.controller';
import { InstructorStudentsController } from './instructor-students.controller';
import { InstructorTransactionsController } from './instructor-transactions.controller';
import { InstructorDocumentsController } from './instructor-documents.controller';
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
