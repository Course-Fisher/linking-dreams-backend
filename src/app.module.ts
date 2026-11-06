import { Module } from '@nestjs/common';

import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AppAuthModule } from '@config/auth.module';
import { DatabaseModule } from '@db/database.module';
import { SharedModule } from '@shared/shared.module';
import { StorageModule } from '@storage/storage.module';
import { EmailModule } from '@email/email.module';

import { CoursesModule } from '@modules/courses/courses.module';
import { SectionsModule } from '@modules/courses/sections/sections.module';
import { LessonsModule } from '@modules/courses/lessons/lessons.module';
import { AnnouncementsModule } from '@modules/courses/announcements/announcements.module';
import { ReviewsModule } from '@modules/courses/reviews/reviews.module';
import { CategoriesModule } from '@modules/courses/categories/categories.module';
import { WishlistsModule } from '@modules/courses/wishlists/wishlists.module';
import { ForumsModule } from '@modules/courses/forums/forums.module';
import { CourseChatModule } from '@modules/courses/chat/course-chat.module';

import { EnrollmentsModule } from '@modules/commerce/enrollments/enrollments.module';
import { TransactionsModule } from '@modules/commerce/transactions/transactions.module';
import { TransactionsCleanupModule } from '@modules/commerce/transactions/transactions-cleanup.module';
import { PaymentsModule } from '@modules/commerce/payments/payments.module';
import { CouponsModule } from '@modules/commerce/coupons/coupons.module';
import { RefundsModule } from '@modules/commerce/refunds/refunds.module';
import { FinanceModule } from '@modules/commerce/finance/finance.module';

import { ProgressModule } from '@modules/learning/progress/progress.module';
import { CertificatesModule } from '@modules/learning/certificates/certificates.module';
import { QuizzesModule } from '@modules/learning/quizzes/quizzes.module';
import { QaModule } from '@modules/learning/qa/qa.module';
import { AttendanceModule } from '@modules/learning/attendance/attendance.module';
import { InstructorDocumentsModule } from '@modules/users/instructor-documents/instructor-documents.module';

import { AccountsModule } from '@modules/users/accounts/accounts.module';
import { StudentsModule } from '@modules/users/students/students.module';
import { InstructorProfilesModule } from '@modules/users/instructor-profiles/instructor-profiles.module';
import { InstructorAnalyticsModule } from '@modules/users/instructor-analytics/instructor-analytics.module';

import { BannersModule } from '@modules/platform/banners/banners.module';
import { AdvertisementsModule } from '@modules/platform/advertisements/advertisements.module';
import { FaqsModule } from '@modules/platform/faqs/faqs.module';
import { CustomerCareModule } from '@modules/platform/customer-care/customer-care.module';
import { NotificationsModule } from '@modules/platform/notifications/notifications.module';
import { SettingsModule } from '@modules/platform/settings/settings.module';
import { UploadsModule } from '@modules/platform/uploads/uploads.module';
import { UiPreferencesModule } from '@modules/platform/ui-preferences/ui-preferences.module';
import { AdminAnalyticsModule } from '@modules/platform/admin-analytics/admin-analytics.module';

import { InstructorModule } from '@modules/instructor/instructor.module';
import { HealthModule } from '@modules/health/health.module';
import { OrganizationModule } from '@modules/organization/organization.module';
import { ActivityModule } from '@modules/activity/activity.module';
import { I18nModule } from '@modules/platform/i18n/i18n.module';
import { InstructorReviewModule } from '@modules/users/instructor-review/instructor-review.module';

import { CourseModulesModule } from '@modules/live-classes/course-modules/course-modules.module';
import { ModuleNotesModule } from '@modules/live-classes/module-notes/module-notes.module';
import { ModuleResourcesModule } from '@modules/live-classes/module-resources/module-resources.module';
import { ModuleAssignmentsModule } from '@modules/live-classes/module-assignments/module-assignments.module';
import { ModuleAnnouncementsModule } from '@modules/live-classes/module-announcements/module-announcements.module';
import { ModuleQueriesModule } from '@modules/live-classes/module-queries/module-queries.module';
import { ModuleAttendanceModule } from '@modules/live-classes/module-attendance/module-attendance.module';
import { ModuleProgressModule } from '@modules/live-classes/module-progress/module-progress.module';
import { ClassRemindersModule } from '@modules/live-classes/class-reminders/class-reminders.module';
import { ModuleLifecycleModule } from '@modules/live-classes/module-lifecycle/module-lifecycle.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    SharedModule,
    StorageModule,
    EmailModule,
    AppAuthModule,

    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000,
          limit: 100,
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
    ForumsModule,
    CourseChatModule,

    EnrollmentsModule,
    TransactionsModule,
    TransactionsCleanupModule,
    PaymentsModule,
    CouponsModule,
    RefundsModule,
    FinanceModule,

    ProgressModule,
    CertificatesModule,
    QuizzesModule,
    QaModule,
    AttendanceModule,
    InstructorDocumentsModule,

    StudentsModule,
    AccountsModule,
    InstructorProfilesModule,
    InstructorAnalyticsModule,

    BannersModule,
    AdvertisementsModule,
    FaqsModule,
    CustomerCareModule,
    NotificationsModule,
    SettingsModule,
    UploadsModule,
    UiPreferencesModule,
    AdminAnalyticsModule,

    InstructorModule,
    HealthModule,
    OrganizationModule,
    ActivityModule,
    I18nModule,
    InstructorReviewModule,

    CourseModulesModule,
    ModuleNotesModule,
    ModuleResourcesModule,
    ModuleAssignmentsModule,
    ModuleAnnouncementsModule,
    ModuleQueriesModule,
    ModuleAttendanceModule,
    ModuleProgressModule,
    ClassRemindersModule,
    ModuleLifecycleModule,
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
