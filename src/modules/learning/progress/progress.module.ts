import { Module } from '@nestjs/common';
import { ModuleProgressModule } from '@modules/live-classes/module-progress/module-progress.module';
import { ProgressController } from './progress.controller';
import { ProgressService } from './progress.service';

@Module({
  imports: [ModuleProgressModule],
  controllers: [ProgressController],
  providers: [ProgressService],
  exports: [ProgressService],
})
export class ProgressModule {}
