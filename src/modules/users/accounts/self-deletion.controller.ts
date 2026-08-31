import { Body, Controller, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';

import { ConfirmAccountDeletionDto } from './dto/confirm-account-deletion.dto';
import { RequestAccountDeletionDto } from './dto/request-account-deletion.dto';
import { SelfDeletionService } from './self-deletion.service';

@ApiExcludeController()
@Controller('account-deletion')
export class SelfDeletionController {
  constructor(private readonly selfDeletionService: SelfDeletionService) {}

  @Post('request')
  @AllowAnonymous()
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  async request(@Body() dto: RequestAccountDeletionDto) {
    await this.selfDeletionService.requestDeletion(dto.email);
    return { success: true };
  }

  @Post('confirm')
  @AllowAnonymous()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  confirm(@Body() dto: ConfirmAccountDeletionDto) {
    return this.selfDeletionService.confirmDeletion(dto.token);
  }
}
