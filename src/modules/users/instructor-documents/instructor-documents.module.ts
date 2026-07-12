import { Module } from '@nestjs/common';
import { InstructorDocumentsController } from './instructor-documents.controller';
import { InstructorDocumentsService } from './instructor-documents.service';

@Module({
  controllers: [InstructorDocumentsController],
  providers: [InstructorDocumentsService],
  exports: [InstructorDocumentsService],
})
export class InstructorDocumentsModule {}
