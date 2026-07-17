import { Body, Controller, Get, Patch } from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';

import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @MemberHasPermission({ permissions: { settings: ['read'] } })
  get() {
    return this.settingsService.get();
  }

  @Get('payment-qr')
  getPaymentQr() {
    return this.settingsService.getPaymentQr();
  }

  @Patch()
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  update(@Body() updateSettingsDto: UpdateSettingsDto) {
    return this.settingsService.update(updateSettingsDto);
  }
}
