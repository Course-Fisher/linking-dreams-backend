import { Global, Module } from '@nestjs/common';
import { AuthorizationService } from '../../modules/content/common/authorization.service';
import { CourseOwnershipService } from './course-ownership.service';

@Global()
@Module({
  providers: [AuthorizationService, CourseOwnershipService],
  exports: [AuthorizationService, CourseOwnershipService],
})
export class SharedModule {}
