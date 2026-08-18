import { Module } from '@nestjs/common';
import { UiPreferencesController } from './ui-preferences.controller';
import { UiPreferencesService } from './ui-preferences.service';

@Module({
  controllers: [UiPreferencesController],
  providers: [UiPreferencesService],
  exports: [UiPreferencesService],
})
export class UiPreferencesModule {}
