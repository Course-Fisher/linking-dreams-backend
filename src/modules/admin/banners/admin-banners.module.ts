import { Module } from '@nestjs/common';
import { BannersModule } from '../../content/banners/banners.module';
import { AdminBannersController } from './admin-banners.controller';

@Module({
  imports: [BannersModule],
  controllers: [AdminBannersController],
})
export class AdminBannersModule {}
