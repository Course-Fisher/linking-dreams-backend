import { Module } from '@nestjs/common';
import { InstructorDocumentsModule } from '../../users/instructor-documents/instructor-documents.module';
import { InstructorOnboardingService } from './instructor-onboarding.service';
import { AdminInstructorProfilesController } from './admin-instructor-profiles.controller';
import { InstructorProfilesController } from './instructor-profiles.controller';
import { InstructorPublicProfileService } from './instructor-public-profile.service';
import { InstructorsPublicController } from './instructors-public.controller';

import { InstructorReviewModule } from '../instructor-review/instructor-review.module';

@Module({
  imports: [InstructorReviewModule, InstructorDocumentsModule],
  controllers: [
    InstructorsPublicController,
    InstructorProfilesController,
    AdminInstructorProfilesController,
  ],
  providers: [InstructorOnboardingService, InstructorPublicProfileService],
  exports: [InstructorOnboardingService, InstructorPublicProfileService],
})
export class InstructorProfilesModule {}
