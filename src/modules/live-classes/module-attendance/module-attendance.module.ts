import { Module } from '@nestjs/common';
import { CourseModulesModule } from '../course-modules/course-modules.module';
import { ModuleAttendanceController } from './module-attendance.controller';
import { ModuleAttendanceService } from './module-attendance.service';

@Module({
  imports: [CourseModulesModule],
  controllers: [ModuleAttendanceController],
  providers: [ModuleAttendanceService],
  exports: [ModuleAttendanceService],
})
export class ModuleAttendanceModule {}
