import { Module } from '@nestjs/common';

import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';

import { AppAuthModule } from './config/auth.module';
import { DatabaseModule } from './common/database/database.module';
import { SharedModule } from './common/shared/shared.module';
import { CloudinaryModule } from './common/cloudinary/cloudinary.module';
import { EmailModule } from './common/email/email.module';

import { CoursesModule } from './modules/courses/courses.module';
import { SectionsModule } from './modules/courses/sections/sections.module';
import { LessonsModule } from './modules/courses/lessons/lessons.module';
import { AnnouncementsModule } from './modules/courses/announcements/announcements.module';
import { ReviewsModule } from './modules/courses/reviews/reviews.module';
import { CategoriesModule } from './modules/courses/categories/categories.module';
import { WishlistsModule } from './modules/courses/wishlists/wishlists.module';

import { EnrollmentsModule } from './modules/commerce/enrollments/enrollments.module';
import { TransactionsModule } from './modules/commerce/transactions/transactions.module';
import { PaymentsModule } from './modules/commerce/payments/payments.module';
import { CouponsModule } from './modules/commerce/coupons/coupons.module';
import { RefundsModule } from './modules/commerce/refunds/refunds.module';
import { FinanceModule } from './modules/commerce/finance/finance.module';

import { ProgressModule } from './modules/learning/progress/progress.module';
import { CertificatesModule } from './modules/learning/certificates/certificates.module';
import { QuizzesModule } from './modules/learning/quizzes/quizzes.module';
import { QaModule } from './modules/learning/qa/qa.module';
import { AttendanceModule } from './modules/learning/attendance/attendance.module';
import { DocumentsModule } from './modules/learning/documents/documents.module';

import { StudentsModule } from './modules/users/students/students.module';
import { InstructorProfilesModule } from './modules/users/instructor-profiles/instructor-profiles.module';
import { InstructorAnalyticsModule } from './modules/users/instructor-analytics/instructor-analytics.module';

import { BannersModule } from './modules/platform/banners/banners.module';
import { NotificationsModule } from './modules/platform/notifications/notifications.module';
import { SettingsModule } from './modules/platform/settings/settings.module';
import { AdminAnalyticsModule } from './modules/platform/admin-analytics/admin-analytics.module';

import { AdminModule } from './modules/admin/admin.module';
import { InstructorModule } from './modules/instructor/instructor.module';
import { OrganizationModule } from './modules/organization/organization.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    SharedModule,
    CloudinaryModule,
    EmailModule,
    AppAuthModule,

    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000,
          limit: 10,
        },
      ],
    }),

    CoursesModule,
    SectionsModule,
    LessonsModule,
    AnnouncementsModule,
    ReviewsModule,
    CategoriesModule,
    WishlistsModule,

    EnrollmentsModule,
    TransactionsModule,
    PaymentsModule,
    CouponsModule,
    RefundsModule,
    FinanceModule,

    ProgressModule,
    CertificatesModule,
    QuizzesModule,
    QaModule,
    AttendanceModule,
    DocumentsModule,

    StudentsModule,
    InstructorProfilesModule,
    InstructorAnalyticsModule,

    BannersModule,
    NotificationsModule,
    SettingsModule,
    AdminAnalyticsModule,

    AdminModule,
    InstructorModule,
    OrganizationModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
