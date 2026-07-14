import { Module } from '@nestjs/common';
import { SectionsService } from './sections.service';
import { SectionsController } from './sections.controller';
import { SectionStudentsController } from './section-students.controller';
import { ResourcesModule } from '../resources/resources.module';

@Module({
  imports: [ResourcesModule],
  controllers: [SectionsController, SectionStudentsController],
  providers: [SectionsService],
  exports: [SectionsService],
})
export class SectionsModule {}
