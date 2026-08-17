import { Module } from '@nestjs/common';
import { CourseModulesController } from './course-modules.controller';
import { CourseModulesStaffController } from './course-modules-staff.controller';
import { CourseModulesService } from './course-modules.service';

@Module({
  controllers: [CourseModulesController, CourseModulesStaffController],
  providers: [CourseModulesService],
  exports: [CourseModulesService],
})
export class CourseModulesModule {}
