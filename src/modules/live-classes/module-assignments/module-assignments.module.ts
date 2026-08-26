import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleAssignmentsController } from './module-assignments.controller';
import { AdminModuleAssignmentsController } from './admin-module-assignments.controller';
import { InstructorModuleAssignmentsController } from './instructor-module-assignments.controller';
import { ModuleAssignmentsService } from './module-assignments.service';
import { ModuleAssignmentSubmissionsService } from './module-assignment-submissions.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [
    ModuleAssignmentsController,
    AdminModuleAssignmentsController,
    InstructorModuleAssignmentsController,
  ],
  providers: [ModuleAssignmentsService, ModuleAssignmentSubmissionsService],
  exports: [ModuleAssignmentsService, ModuleAssignmentSubmissionsService],
})
export class ModuleAssignmentsModule {}
