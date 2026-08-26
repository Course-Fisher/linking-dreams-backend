import { Module } from '@nestjs/common';
import { CoursesModule } from '@modules/courses/courses.module';
import { ReviewsModule } from '@modules/courses/reviews/reviews.module';
import { EnrollmentsModule } from '@modules/commerce/enrollments/enrollments.module';
import { TransactionsModule } from '@modules/commerce/transactions/transactions.module';
import { StudentsModule } from '@modules/users/students/students.module';
import { InstructorAnalyticsModule } from '@modules/users/instructor-analytics/instructor-analytics.module';
import { AdminService } from './admin.service';
import { AdminDashboardController } from './admin-dashboard.controller';
import { InstructorDashboardController } from './instructor-dashboard.controller';

@Module({
  imports: [
    CoursesModule,
    ReviewsModule,
    EnrollmentsModule,
    TransactionsModule,
    StudentsModule,
    InstructorAnalyticsModule,
  ],
  controllers: [AdminDashboardController, InstructorDashboardController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminAnalyticsModule {}
