import { Module } from '@nestjs/common';
import { CoursesModule } from '@modules/courses/courses.module';
import { EnrollmentsModule } from '@modules/commerce/enrollments/enrollments.module';
import { TransactionsModule } from '@modules/commerce/transactions/transactions.module';
import { StudentsModule } from '@modules/users/students/students.module';
import { InstructorAnalyticsModule } from '@modules/users/instructor-analytics/instructor-analytics.module';
import { AdminService } from './admin.service';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [
    CoursesModule,
    EnrollmentsModule,
    TransactionsModule,
    StudentsModule,
    InstructorAnalyticsModule,
  ],
  controllers: [DashboardController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminAnalyticsModule {}
