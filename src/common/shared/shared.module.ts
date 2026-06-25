import { Global, Module } from '@nestjs/common';
import { AuthorizationService } from './authorization.service';
import { CourseOwnershipService } from './course-ownership.service';
import { InstructorContextService } from './instructor-context.service';

@Global()
@Module({
  providers: [
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
  ],
  exports: [
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
  ],
})
export class SharedModule {}
