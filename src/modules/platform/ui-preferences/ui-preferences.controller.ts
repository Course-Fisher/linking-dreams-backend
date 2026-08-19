import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SetUiPreferencesDto } from './dto/set-ui-preferences.dto';
import { UiPreferencesService } from './ui-preferences.service';

@ApiTags('UI Preferences')
@ApiBearerAuth()
@Controller('ui-preferences')
@UseGuards(AuthGuard)
export class UiPreferencesController {
  constructor(private readonly uiPreferencesService: UiPreferencesService) {}

  @Get()
  get(@Session() session: UserSession) {
    return this.uiPreferencesService.get(session.user.id);
  }

  @Patch()
  update(@Session() session: UserSession, @Body() dto: SetUiPreferencesDto) {
    return this.uiPreferencesService.update(session.user.id, dto);
  }

  @Delete()
  reset(@Session() session: UserSession) {
    return this.uiPreferencesService.reset(session.user.id);
  }
}
