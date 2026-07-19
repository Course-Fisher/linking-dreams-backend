import { Body, Controller, Get, Patch } from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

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
