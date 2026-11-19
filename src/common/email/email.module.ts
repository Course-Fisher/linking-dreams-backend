import { Global, Module } from '@nestjs/common';
import { AuthEmailService } from './auth-emails';
import { EmailService } from './email.service';
import { InstructorEmailService } from './instructor-emails';
import { InvoiceEmailService } from './invoice-emails';
import { RefundEmailService } from './refund-emails';

@Global()
@Module({
  providers: [
    EmailService,
    AuthEmailService,
    InvoiceEmailService,
    InstructorEmailService,
    RefundEmailService,
  ],
  exports: [
    EmailService,
    AuthEmailService,
    InvoiceEmailService,
    InstructorEmailService,
    RefundEmailService,
  ],
})
export class EmailModule {}
