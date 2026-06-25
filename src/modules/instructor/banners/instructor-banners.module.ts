import { Module } from '@nestjs/common';
import { BannersModule } from '../../content/banners/banners.module';
import { InstructorBannersController } from './instructor-banners.controller';

@Module({
  imports: [BannersModule],
  controllers: [InstructorBannersController],
})
export class InstructorBannersModule {}
