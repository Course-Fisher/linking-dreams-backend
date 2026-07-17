import { Module } from '@nestjs/common';
import { AssignmentsController } from './assignments.controller';
import { CourseAssignmentsController } from './course-assignments.controller';
import { LessonAssignmentsController } from './lesson-assignments.controller';
import { AssignmentsService } from './assignments.service';
import { AssignmentSubmissionsService } from './assignment-submissions.service';

@Module({
  controllers: [
    AssignmentsController,
    LessonAssignmentsController,
    CourseAssignmentsController,
  ],
  providers: [AssignmentsService, AssignmentSubmissionsService],
  exports: [AssignmentsService, AssignmentSubmissionsService],
})
export class AssignmentsModule {}
