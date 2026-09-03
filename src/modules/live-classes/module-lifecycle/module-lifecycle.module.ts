import { Module } from '@nestjs/common';
import { ModuleLifecycleService } from './module-lifecycle.service';

@Module({
  providers: [ModuleLifecycleService],
})
export class ModuleLifecycleModule {}
