import { Module } from '@nestjs/common';
import { InstructorDocumentsModule } from '../../users/instructor-documents/instructor-documents.module';
import { InstructorOnboardingService } from './instructor-onboarding.service';

@Module({
  imports: [InstructorDocumentsModule],
  providers: [InstructorOnboardingService],
  exports: [InstructorOnboardingService],
})
export class InstructorProfilesModule {}
