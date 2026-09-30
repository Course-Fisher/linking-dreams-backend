import { Module } from '@nestjs/common';
import { AdminShowcaseController } from './admin-showcase.controller';
import { ShowcaseService } from './showcase.service';

@Module({
  controllers: [AdminShowcaseController],
  providers: [ShowcaseService],
  exports: [ShowcaseService],
})
export class ShowcaseModule {}
