import { Module } from '@nestjs/common';
import { AttendanceModule } from '@modules/learning/attendance/attendance.module';
import { PerformanceRecordsService } from './performance-records.service';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Module({
  imports: [AttendanceModule],
  controllers: [StudentsController],
  providers: [StudentsService, PerformanceRecordsService],
  exports: [StudentsService, PerformanceRecordsService],
})
export class StudentsModule {}
