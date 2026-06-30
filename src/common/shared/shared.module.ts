import { Global, Module } from '@nestjs/common';
import { AuthorizationService } from './authorization.service';
import { CourseOwnershipGuard } from './course-ownership.guard';
import { CourseOwnershipService } from './course-ownership.service';
import { InstructorContextService } from './instructor-context.service';

@Global()
@Module({
  providers: [
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
  ],
  exports: [
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
  ],
})
export class SharedModule {}
