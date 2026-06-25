import { Module } from '@nestjs/common';
import { InstructorController } from './instructor.controller';
import { InstructorOnboardingService } from './instructor-onboarding.service';
import { InstructorDashboardService } from './instructor-dashboard.service';
import { InstructorListener } from './instructor.listener';
import { InstructorOrganizationHook } from './instructor-organization.hook';
import { TransactionsModule } from '../content/transactions/transactions.module';
import { InstructorDocumentsModule } from './documents/documents.module';
import { CoursesModule } from '../content/courses/courses.module';
import { EnrollmentsModule } from '../content/enrollments/enrollments.module';
import { StudentsModule } from '../content/students/students.module';
import { InstructorCoursesModule } from './courses/instructor-courses.module';
import { InstructorStudentsModule } from './students/instructor-students.module';
import { InstructorEnrollmentsModule } from './enrollments/instructor-enrollments.module';
import { InstructorTransactionsModule } from './transactions/instructor-transactions.module';
import { InstructorBannersModule } from './banners/instructor-banners.module';

@Module({
  imports: [
    TransactionsModule,
    InstructorDocumentsModule,
    CoursesModule,
    EnrollmentsModule,
    StudentsModule,
    InstructorCoursesModule,
    InstructorStudentsModule,
    InstructorEnrollmentsModule,
    InstructorTransactionsModule,
    InstructorBannersModule,
  ],
  controllers: [InstructorController],
  providers: [
    InstructorOnboardingService,
    InstructorDashboardService,
    InstructorListener,
    InstructorOrganizationHook,
  ],
  exports: [InstructorOnboardingService, InstructorDashboardService],
})
export class InstructorModule {}
