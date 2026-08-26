import { Controller, Get, Param } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { I18nService } from './i18n.service';

@ApiExcludeController()
@Controller('i18n')
export class I18nController {
  constructor(private readonly i18nService: I18nService) {}

  @Get('locales')
  @AllowAnonymous()
  listLocales() {
    return this.i18nService.listLocales();
  }

  @Get(':locale')
  @AllowAnonymous()
  getDictionary(@Param('locale') locale: string) {
    return this.i18nService.getDictionary(locale);
  }
}
