import { Body, Controller, Get, Patch } from '@nestjs/common';
import { MemberHasPermission } from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@ApiExcludeController()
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
