import { Global, Module } from '@nestjs/common';
import { AuthEmailService } from './auth-emails';
import { EmailService } from './email.service';
import { InvoiceEmailService } from './invoice-emails';
import { RefundEmailService } from './refund-emails';

@Global()
@Module({
  providers: [
    EmailService,
    AuthEmailService,
    InvoiceEmailService,
    RefundEmailService,
  ],
  exports: [
    EmailService,
    AuthEmailService,
    InvoiceEmailService,
    RefundEmailService,
  ],
})
export class EmailModule {}
