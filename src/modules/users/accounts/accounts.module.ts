import { Module } from '@nestjs/common';
import {
  InstructorAccountsController,
  MemberAccountsController,
  StudentAccountsController,
} from './admin-accounts.controller';
import { AccountsService } from './accounts.service';

@Module({
  controllers: [
    StudentAccountsController,
    InstructorAccountsController,
    MemberAccountsController,
  ],
  providers: [AccountsService],
  exports: [AccountsService],
})
export class AccountsModule {}
