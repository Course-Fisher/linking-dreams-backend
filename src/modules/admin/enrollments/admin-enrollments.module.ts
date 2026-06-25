import { Module } from '@nestjs/common';
import { EnrollmentsModule } from '../../content/enrollments/enrollments.module';
import { AdminEnrollmentsController } from './admin-enrollments.controller';

@Module({
  imports: [EnrollmentsModule],
  controllers: [AdminEnrollmentsController],
})
export class AdminEnrollmentsModule {}
