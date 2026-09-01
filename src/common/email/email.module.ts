import { Global, Module } from '@nestjs/common';
import { AuthEmailService } from './auth-emails';
import { EmailService } from './email.service';

@Global()
@Module({
  providers: [EmailService, AuthEmailService],
  exports: [EmailService, AuthEmailService],
})
export class EmailModule {}
