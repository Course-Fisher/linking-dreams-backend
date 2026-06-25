import { Module } from '@nestjs/common';
import { InstructorDocumentsService } from './documents.service';

@Module({
  providers: [InstructorDocumentsService],
  exports: [InstructorDocumentsService],
})
export class DocumentsModule {}
