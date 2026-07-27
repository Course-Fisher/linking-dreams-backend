import { Global, Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AttachmentUploadService } from './attachment-upload.service';
import { AuthorizationService } from './authorization.service';
import { CourseOwnershipGuard } from './course-ownership.guard';
import { CourseOwnershipService } from './course-ownership.service';
import { DocumentsService } from './documents.service';
import { InstructorContextService } from './instructor-context.service';
import { StudentCourseAccessService } from './student-course-access.service';

@Global()
@Module({
  providers: [
    Reflector,
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
    StudentCourseAccessService,
    DocumentsService,
    AttachmentUploadService,
  ],
  exports: [
    Reflector,
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
    StudentCourseAccessService,
    DocumentsService,
    AttachmentUploadService,
  ],
})
export class SharedModule {}
