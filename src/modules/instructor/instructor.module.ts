import { Module } from '@nestjs/common';

import { InstructorListener } from './instructor.listener';
import { InstructorMeController } from './instructor-me.controller';
import { InstructorMeService } from './instructor-me.service';

@Module({
  controllers: [InstructorMeController],
  providers: [InstructorListener, InstructorMeService],
})
export class InstructorModule {}
