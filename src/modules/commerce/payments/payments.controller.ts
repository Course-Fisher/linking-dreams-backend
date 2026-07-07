import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';

import { PaymentsService } from './payments.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';

@Controller('payments')
export class PaymentsController {
  private readonly returnDeeplink: string;

  constructor(
    private readonly paymentsService: PaymentsService,
    config: ConfigService,
  ) {
    this.returnDeeplink =
      config.get<string>('PAYMENT_RETURN_DEEPLINK') ??
      'linking_dreams://payment';
  }

  @Post(':provider/initiate')
  initiate(
    @Param('provider') provider: string,
    @Body() dto: InitiatePaymentDto,
    @Session() session: UserSession,
  ) {
    return this.paymentsService.initiate(dto.transactionId, provider, session);
  }

  @Get(':provider/success')
  @AllowAnonymous()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async success(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    const result = await this.paymentsService
      .handleCallback(provider, query)
      .catch(() => null);
    const status = result?.accessGranted ? 'success' : 'failure';
    const txn = result?.transaction.id ?? '';
    res.redirect(this.deeplink(status, txn));
  }

  @Get(':provider/failure')
  @AllowAnonymous()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async failure(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    await this.paymentsService
      .handleCallback(provider, query)
      .catch(() => null);
    res.redirect(this.deeplink('failure', ''));
  }

  @Get(':provider/status/:providerRef')
  status(
    @Param('providerRef') providerRef: string,
    @Session() session: UserSession,
  ) {
    return this.paymentsService.verifyByRef(providerRef, session);
  }

  private deeplink(status: string, txn: number | string): string {
    const sep = this.returnDeeplink.includes('?') ? '&' : '?';
    return `${this.returnDeeplink}${sep}status=${status}&txn=${txn}`;
  }
}
