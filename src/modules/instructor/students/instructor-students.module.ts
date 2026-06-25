import { Module } from '@nestjs/common';
import { StudentsModule } from '../../content/students/students.module';
import { InstructorStudentsController } from './instructor-students.controller';

@Module({
  imports: [StudentsModule],
  controllers: [InstructorStudentsController],
})
export class InstructorStudentsModule {}
