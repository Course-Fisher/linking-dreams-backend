import { Module } from '@nestjs/common';
import { CourseModulesController } from './course-modules.controller';
import { AdminCourseModulesController } from './admin-course-modules.controller';
import { InstructorCourseModulesController } from './instructor-course-modules.controller';
import { CourseModulesService } from './course-modules.service';

import {
  AdminOfferResponsesController,
  InstructorOfferResponsesController,
} from './offer-responses.controller';

@Module({
  controllers: [
    CourseModulesController,
    AdminCourseModulesController,
    InstructorCourseModulesController,
    AdminOfferResponsesController,
    InstructorOfferResponsesController,
  ],
  providers: [CourseModulesService],
  exports: [CourseModulesService],
})
export class CourseModulesModule {}
