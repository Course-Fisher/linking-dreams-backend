import { Module } from '@nestjs/common';
import { AssignmentsController } from './assignments.controller';
import { AdminAssignmentsController } from './admin-assignments.controller';
import { InstructorAssignmentsController } from './instructor-assignments.controller';
import { CourseAssignmentsController } from './course-assignments.controller';
import { AdminLessonAssignmentsController } from './admin-lesson-assignments.controller';
import { InstructorLessonAssignmentsController } from './instructor-lesson-assignments.controller';
import { AssignmentsService } from './assignments.service';
import { AssignmentSubmissionsService } from './assignment-submissions.service';

@Module({
  controllers: [
    AssignmentsController,
    AdminAssignmentsController,
    InstructorAssignmentsController,
    AdminLessonAssignmentsController,
    InstructorLessonAssignmentsController,
    CourseAssignmentsController,
  ],
  providers: [AssignmentsService, AssignmentSubmissionsService],
  exports: [AssignmentsService, AssignmentSubmissionsService],
})
export class AssignmentsModule {}
