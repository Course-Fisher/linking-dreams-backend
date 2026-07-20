import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  AllowAnonymous,
  MemberHasPermission,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('public')
  @AllowAnonymous()
  getPublic() {
    return this.settingsService.getPublic();
  }

  @Get('contact')
  @AllowAnonymous()
  getContact() {
    return this.settingsService.getContact();
  }

  @Get('terms')
  @AllowAnonymous()
  getTerms() {
    return this.settingsService.getTerms();
  }

  @Get('privacy')
  @AllowAnonymous()
  getPrivacy() {
    return this.settingsService.getPrivacy();
  }

  @ApiExcludeEndpoint()
  @Get()
  @MemberHasPermission({ permissions: { settings: ['read'] } })
  get() {
    return this.settingsService.get();
  }

  @Get('payment-qr')
  getPaymentQr() {
    return this.settingsService.getPaymentQr();
  }

  @ApiExcludeEndpoint()
  @Patch()
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  update(@Body() updateSettingsDto: UpdateSettingsDto) {
    return this.settingsService.update(updateSettingsDto);
  }
}
