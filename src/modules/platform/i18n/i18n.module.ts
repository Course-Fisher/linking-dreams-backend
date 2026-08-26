import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { I18nInterceptor } from './i18n.interceptor';
import { I18nController } from './i18n.controller';
import { AdminI18nController } from './admin-i18n.controller';
import { I18nService } from './i18n.service';

@Module({
  controllers: [I18nController, AdminI18nController],
  providers: [
    I18nService,
    { provide: APP_INTERCEPTOR, useClass: I18nInterceptor },
  ],
  exports: [I18nService],
})
export class I18nModule {}
