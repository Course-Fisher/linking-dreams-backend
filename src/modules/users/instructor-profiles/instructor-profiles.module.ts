import { Module } from '@nestjs/common';
import { InstructorDocumentsModule } from '../../users/instructor-documents/instructor-documents.module';
import { InstructorOnboardingService } from './instructor-onboarding.service';
import { InstructorProfilesController } from './instructor-profiles.controller';
import { InstructorPublicProfileService } from './instructor-public-profile.service';
import { InstructorsPublicController } from './instructors-public.controller';

@Module({
  imports: [InstructorDocumentsModule],
  controllers: [InstructorsPublicController, InstructorProfilesController],
  providers: [InstructorOnboardingService, InstructorPublicProfileService],
  exports: [InstructorOnboardingService, InstructorPublicProfileService],
})
export class InstructorProfilesModule {}
