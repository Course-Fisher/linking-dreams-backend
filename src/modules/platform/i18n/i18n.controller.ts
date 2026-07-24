import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  AllowAnonymous,
  MemberHasPermission,
} from '@thallesp/nestjs-better-auth';
import { UpsertTranslationDto } from './dto/upsert-translation.dto';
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

  @Put(':locale/:key')
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  upsert(
    @Param('locale') locale: string,
    @Param('key') key: string,
    @Body() dto: UpsertTranslationDto,
  ) {
    return this.i18nService.upsert(locale, key, dto.value);
  }
}
