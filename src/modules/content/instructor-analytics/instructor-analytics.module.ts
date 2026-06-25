import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { InstructorDashboardService } from './instructor-dashboard.service';

@Module({
  imports: [DocumentsModule],
  providers: [InstructorDashboardService],
  exports: [InstructorDashboardService],
})
export class InstructorAnalyticsModule {}
