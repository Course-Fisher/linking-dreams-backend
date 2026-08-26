import { Module } from '@nestjs/common';
import { AttendanceModule } from '@modules/learning/attendance/attendance.module';
import { ResourcesModule } from '@modules/courses/resources/resources.module';
import { AssignmentsModule } from '@modules/courses/assignments/assignments.module';
import { PerformanceRecordsService } from './performance-records.service';
import { AdminStudentsController } from './admin-students.controller';
import { InstructorStudentsController } from './instructor-students.controller';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Module({
  imports: [AttendanceModule, ResourcesModule, AssignmentsModule],
  controllers: [
    StudentsController,
    AdminStudentsController,
    InstructorStudentsController,
  ],
  providers: [StudentsService, PerformanceRecordsService],
  exports: [StudentsService, PerformanceRecordsService],
})
export class StudentsModule {}
