import { Module } from '@nestjs/common';

import { InstructorListener } from './instructor.listener';
import { InstructorOrganizationHook } from './instructor-organization.hook';

@Module({
  providers: [InstructorListener, InstructorOrganizationHook],
})
export class InstructorModule {}
