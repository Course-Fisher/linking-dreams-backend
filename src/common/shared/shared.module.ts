import { Global, Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AttachmentUploadService } from './attachment-upload.service';
import { AuthorizationService } from './authorization.service';
import { CourseOwnershipGuard } from './course-ownership.guard';
import { CourseOwnershipService } from './course-ownership.service';
import { CourseScopeGuard } from './course-scope.guard';
import { DocumentsService } from './documents.service';
import { InstructorContextService } from './instructor-context.service';
import { MemberScopeService } from './member-scope.service';
import { PermissionGuard } from './permission.guard';
import { StudentCourseAccessService } from './student-course-access.service';

@Global()
@Module({
  providers: [
    Reflector,
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
    CourseScopeGuard,
    PermissionGuard,
    StudentCourseAccessService,
    DocumentsService,
    AttachmentUploadService,
    MemberScopeService,
  ],
  exports: [
    Reflector,
    AuthorizationService,
    CourseOwnershipService,
    InstructorContextService,
    CourseOwnershipGuard,
    CourseScopeGuard,
    PermissionGuard,
    StudentCourseAccessService,
    DocumentsService,
    AttachmentUploadService,
    MemberScopeService,
  ],
})
export class SharedModule {}
