import { Module } from '@nestjs/common';
import { CoursesModule } from '@modules/courses/courses.module';
import { InstructorDocumentsModule } from '../../users/instructor-documents/instructor-documents.module';
import { InstructorDashboardService } from './instructor-dashboard.service';

@Module({
  imports: [InstructorDocumentsModule, CoursesModule],
  providers: [InstructorDashboardService],
  exports: [InstructorDashboardService],
})
export class InstructorAnalyticsModule {}
