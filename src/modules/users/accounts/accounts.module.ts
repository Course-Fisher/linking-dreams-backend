import { Module } from '@nestjs/common';
import {
  InstructorAccountsController,
  MemberAccountsController,
  StudentAccountsController,
} from './admin-accounts.controller';
import { AccountsService } from './accounts.service';
import { SelfDeletionController } from './self-deletion.controller';
import { SelfDeletionService } from './self-deletion.service';

@Module({
  controllers: [
    StudentAccountsController,
    InstructorAccountsController,
    MemberAccountsController,
    SelfDeletionController,
  ],
  providers: [AccountsService, SelfDeletionService],
  exports: [AccountsService],
})
export class AccountsModule {}
