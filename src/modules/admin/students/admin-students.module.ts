import { Module } from '@nestjs/common';
import { StudentsModule } from '../../content/students/students.module';
import { AdminStudentsController } from './admin-students.controller';

@Module({
  imports: [StudentsModule],
  controllers: [AdminStudentsController],
})
export class AdminStudentsModule {}
