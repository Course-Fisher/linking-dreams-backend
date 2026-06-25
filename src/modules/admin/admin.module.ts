import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { TransactionsModule } from '../content/transactions/transactions.module';
import { CoursesModule } from '../content/courses/courses.module';
import { EnrollmentsModule } from '../content/enrollments/enrollments.module';
import { StudentsModule } from '../content/students/students.module';
import { AdminCoursesModule } from './courses/admin-courses.module';
import { AdminStudentsModule } from './students/admin-students.module';
import { AdminEnrollmentsModule } from './enrollments/admin-enrollments.module';
import { AdminTransactionsModule } from './transactions/admin-transactions.module';
import { AdminBannersModule } from './banners/admin-banners.module';

@Module({
  imports: [
    TransactionsModule,
    CoursesModule,
    EnrollmentsModule,
    StudentsModule,
    AdminCoursesModule,
    AdminStudentsModule,
    AdminEnrollmentsModule,
    AdminTransactionsModule,
    AdminBannersModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
