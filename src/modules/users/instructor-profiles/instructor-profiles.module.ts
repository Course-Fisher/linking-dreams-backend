import { Module } from '@nestjs/common';
import { DocumentsModule } from '../../learning/documents/documents.module';
import { InstructorOnboardingService } from './instructor-onboarding.service';

@Module({
  imports: [DocumentsModule],
  providers: [InstructorOnboardingService],
  exports: [InstructorOnboardingService],
})
export class InstructorProfilesModule {}
