import { Module } from '@nestjs/common';
import { InstructorDocumentsService } from './instructor-documents.service';

@Module({
  providers: [InstructorDocumentsService],
  exports: [InstructorDocumentsService],
})
export class InstructorDocumentsModule {}
