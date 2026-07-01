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
import { DocumentsModule } from './documents/documents.module';
import { InstructorProfilesModule } from './instructor-profiles/instructor-profiles.module';
import { InstructorAnalyticsModule } from './instructor-analytics/instructor-analytics.module';
import { AdminAnalyticsModule } from './admin-analytics/admin-analytics.module';
import { ProgressModule } from './progress/progress.module';
import { CertificatesModule } from './certificates/certificates.module';
import { QuizzesModule } from './quizzes/quizzes.module';
import { QaModule } from './qa/qa.module';
import { AttendanceModule } from './attendance/attendance.module';
import { CouponsModule } from './coupons/coupons.module';
import { RefundsModule } from './refunds/refunds.module';
import { FinanceModule } from './finance/finance.module';
import { SettingsModule } from './settings/settings.module';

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
    DocumentsModule,
    InstructorProfilesModule,
    InstructorAnalyticsModule,
    AdminAnalyticsModule,
    ProgressModule,
    CertificatesModule,
    QuizzesModule,
    QaModule,
    AttendanceModule,
    CouponsModule,
    RefundsModule,
    FinanceModule,
    SettingsModule,
  ],
})
export class ContentModule {}
