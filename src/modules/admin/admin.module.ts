import { Module } from '@nestjs/common';
import {
  AdminController,
  AdminTransactionController,
} from './admin.controller';
import { AdminService } from './admin.service';
import { TransactionsModule } from '../content/transactions/transactions.module';
import { CoursesModule } from '../content/courses/courses.module';
import { EnrollmentsModule } from '../content/enrollments/enrollments.module';
import { StudentsModule } from '../content/students/students.module';
import { OrganizationModule } from './organization/organization.module';

@Module({
  imports: [
    TransactionsModule,
    CoursesModule,
    EnrollmentsModule,
    StudentsModule,
    OrganizationModule,
  ],
  controllers: [AdminController, AdminTransactionController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
