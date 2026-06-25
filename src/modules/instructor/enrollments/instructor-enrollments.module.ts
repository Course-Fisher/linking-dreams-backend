import { Module } from '@nestjs/common';
import { EnrollmentsModule } from '../../content/enrollments/enrollments.module';
import { InstructorEnrollmentsController } from './instructor-enrollments.controller';

@Module({
  imports: [EnrollmentsModule],
  controllers: [InstructorEnrollmentsController],
})
export class InstructorEnrollmentsModule {}
