import { Global, Module } from '@nestjs/common';
import { AuthorizationService } from './authorization.service';
import { CourseOwnershipGuard } from './course-ownership.guard';
import { CourseOwnershipService } from './course-ownership.service';
import { DocumentsService } from './documents.service';
import { InstructorContextService } from './instructor-context.service';
import { StudentCourseAccessService } from './student-course-access.service';

@Global()
@Module({
  providers: [
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
    StudentCourseAccessService,
    DocumentsService,
  ],
  exports: [
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
    StudentCourseAccessService,
    DocumentsService,
  ],
})
export class SharedModule {}
