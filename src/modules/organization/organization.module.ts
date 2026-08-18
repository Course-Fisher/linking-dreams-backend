import { Module } from '@nestjs/common';
import { ActivityModule } from '@modules/activity/activity.module';
import { AccountsModule } from '@modules/users/accounts/accounts.module';
import { OrganizationController } from './organization.controller';
import { OrganizationService } from './organization.service';

@Module({
  imports: [ActivityModule, AccountsModule],
  controllers: [OrganizationController],
  providers: [OrganizationService],
  exports: [OrganizationService],
})
export class OrganizationModule {}
