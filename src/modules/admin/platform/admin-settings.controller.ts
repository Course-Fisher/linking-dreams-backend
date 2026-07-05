import { Body, Controller, Get, Patch } from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';

import { SettingsService } from '../../platform/settings/settings.service';
import { UpdateSettingsDto } from '../../platform/settings/dto/update-settings.dto';

@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @MemberHasPermission({ permissions: { settings: ['read'] } })
  get() {
    return this.settingsService.get();
  }

  @Patch()
  @MemberHasPermission({ permissions: { settings: ['update'] } })
  update(@Body() updateSettingsDto: UpdateSettingsDto) {
    return this.settingsService.update(updateSettingsDto);
  }
}
