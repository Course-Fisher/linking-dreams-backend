import { Module } from '@nestjs/common';
import { InstructorDocumentsModule } from '../../users/instructor-documents/instructor-documents.module';
import { InstructorDashboardService } from './instructor-dashboard.service';

@Module({
  imports: [InstructorDocumentsModule],
  providers: [InstructorDashboardService],
  exports: [InstructorDashboardService],
})
export class InstructorAnalyticsModule {}
