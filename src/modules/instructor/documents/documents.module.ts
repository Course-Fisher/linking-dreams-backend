import { Module } from '@nestjs/common';
import { InstructorDocumentsController } from './documents.controller';
import { InstructorDocumentsService } from './documents.service';

@Module({
  controllers: [InstructorDocumentsController],
  providers: [InstructorDocumentsService],
  exports: [InstructorDocumentsService],
})
export class InstructorDocumentsModule {}
