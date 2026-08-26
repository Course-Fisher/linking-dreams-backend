import { Body, Controller, Param, Put } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { UpsertTranslationDto } from './dto/upsert-translation.dto';
import { I18nService } from './i18n.service';

@ApiExcludeController()
@Controller('admin/i18n')
export class AdminI18nController {
  constructor(private readonly i18nService: I18nService) {}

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
