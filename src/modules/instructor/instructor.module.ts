import { Module } from '@nestjs/common';

import { InstructorListener } from './instructor.listener';
import { InstructorMeController } from './instructor-me.controller';
import { InstructorMeService } from './instructor-me.service';
import { InstructorOrganizationHook } from './instructor-organization.hook';

@Module({
  controllers: [InstructorMeController],
  providers: [InstructorListener, InstructorOrganizationHook, InstructorMeService],
})
export class InstructorModule {}
