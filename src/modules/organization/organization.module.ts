import { Module } from '@nestjs/common';
import { ActivityModule } from '@modules/activity/activity.module';
import { AccountsModule } from '@modules/users/accounts/accounts.module';
import { AdminOrganizationController } from './admin-organization.controller';
import { OrganizationController } from './organization.controller';
import { OrganizationService } from './organization.service';
import { RoleScopeDiagnosticService } from './role-scope-diagnostic.service';
import { SessionOrganizationHook } from './session-organization.hook';

@Module({
  imports: [ActivityModule, AccountsModule],
  controllers: [OrganizationController, AdminOrganizationController],
  providers: [
    OrganizationService,
    RoleScopeDiagnosticService,
    SessionOrganizationHook,
  ],
  exports: [OrganizationService],
})
export class OrganizationModule {}
