import { Global, Module } from '@nestjs/common';
import { AuthEmailService } from './auth-emails';
import { EmailService } from './email.service';
import { InvoiceEmailService } from './invoice-emails';

@Global()
@Module({
  providers: [EmailService, AuthEmailService, InvoiceEmailService],
  exports: [EmailService, AuthEmailService, InvoiceEmailService],
})
export class EmailModule {}
