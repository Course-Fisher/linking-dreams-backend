import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { InstructorOnboardingService } from './instructor-onboarding.service';
import { SplitNegotiationService } from './split-negotiation.service';

@Module({
  imports: [DocumentsModule],
  providers: [InstructorOnboardingService, SplitNegotiationService],
  exports: [InstructorOnboardingService, SplitNegotiationService],
})
export class InstructorProfilesModule {}
