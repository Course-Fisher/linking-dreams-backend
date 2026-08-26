import { Controller, Get } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SettingsService } from './settings.service';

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

  @Get('payment-qr')
  getPaymentQr() {
    return this.settingsService.getPaymentQr();
  }
}
