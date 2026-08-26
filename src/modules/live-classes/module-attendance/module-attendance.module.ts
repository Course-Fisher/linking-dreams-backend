import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleAttendanceController } from './module-attendance.controller';
import { AdminModuleAttendanceController } from './admin-module-attendance.controller';
import { InstructorModuleAttendanceController } from './instructor-module-attendance.controller';
import { ModuleAttendanceService } from './module-attendance.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [
    ModuleAttendanceController,
    AdminModuleAttendanceController,
    InstructorModuleAttendanceController,
  ],
  providers: [ModuleAttendanceService],
  exports: [ModuleAttendanceService],
})
export class ModuleAttendanceModule {}
