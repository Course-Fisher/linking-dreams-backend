import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { PaymentsService } from './payments.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  private readonly returnDeeplink: string;
  private readonly webReturnUrl: string;

  constructor(
    private readonly paymentsService: PaymentsService,
    config: ConfigService,
  ) {
    this.returnDeeplink =
      config.get<string>('PAYMENT_RETURN_DEEPLINK') ??
      'linking_dreams://payment';
    this.webReturnUrl =
      config.get<string>('FRONTEND_URL') ?? 'http://localhost:8000';
  }

  @Post(':provider/initiate')
  initiate(
    @Param('provider') provider: string,
    @Body() dto: InitiatePaymentDto,
    @Session() session: UserSession,
  ) {
    return this.paymentsService.initiate(
      dto.transactionId,
      provider,
      session,
      dto.platform,
    );
  }

  @ApiExcludeEndpoint()
  @Get(':provider/success')
  @AllowAnonymous()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async success(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    return this.handleSuccess(provider, undefined, query, res);
  }

  @ApiExcludeEndpoint()
  @Get(':provider/success/:platform')
  @AllowAnonymous()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async successWithPlatform(
    @Param('provider') provider: string,
    @Param('platform') platform: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    return this.handleSuccess(provider, platform, query, res);
  }

  private async handleSuccess(
    provider: string,
    platform: string | undefined,
    query: Record<string, string>,
    res: Response,
  ) {
    const result = await this.paymentsService
      .handleCallback(provider, query)
      .catch(() => null);
    const status = result?.accessGranted ? 'success' : 'failure';
    const txn = result?.transaction.id ?? '';
    res.redirect(this.returnUrl(platform, status, txn));
  }

  @ApiExcludeEndpoint()
  @Get(':provider/failure')
  @AllowAnonymous()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async failure(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    return this.handleFailure(provider, undefined, query, res);
  }

  @ApiExcludeEndpoint()
  @Get(':provider/failure/:platform')
  @AllowAnonymous()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async failureWithPlatform(
    @Param('provider') provider: string,
    @Param('platform') platform: string,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    return this.handleFailure(provider, platform, query, res);
  }

  private async handleFailure(
    provider: string,
    platform: string | undefined,
    query: Record<string, string>,
    res: Response,
  ) {
    await this.paymentsService
      .handleCallback(provider, query)
      .catch(() => null);
    res.redirect(this.returnUrl(platform, 'failure', ''));
  }

  @Get(':provider/status/:providerRef')
  status(
    @Param('providerRef') providerRef: string,
    @Session() session: UserSession,
  ) {
    return this.paymentsService.verifyByRef(providerRef, session);
  }

  private returnUrl(
    platform: string | undefined,
    status: string,
    txn: number | string,
  ): string {
    const base =
      platform === 'web'
        ? `${this.webReturnUrl.replace(/\/$/, '')}/checkout/return`
        : this.returnDeeplink;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}status=${status}&txn=${txn}`;
  }
}
