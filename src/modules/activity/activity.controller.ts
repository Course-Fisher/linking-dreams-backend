import { Controller, Get, Query, Session } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  MemberHasPermission,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { MemberScopeService } from '@shared/member-scope.service';
import { ActivityQueryDto } from './dto/activity-query.dto';
import { ActivityService } from './activity.service';

@ApiExcludeController()
@Controller('organization/activity')
export class ActivityController {
  constructor(
    private readonly activityService: ActivityService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { activity: ['read'] } })
  async list(
    @Session() session: UserSession,
    @Query() query: ActivityQueryDto,
  ) {
    const organizationId = this.activityService.assertOrganization(
      session.session.activeOrganizationId,
    );
    return this.activityService.list(
      organizationId,
      {
        id: session.user.id,
        scopeCondition: await this.memberScope.courseCondition(session),
      },
      query,
    );
  }

  @Get('filters')
  @MemberHasPermission({ permissions: { activity: ['read'] } })
  filters(@Session() session: UserSession) {
    const organizationId = this.activityService.assertOrganization(
      session.session.activeOrganizationId,
    );
    return this.activityService.filterOptions(organizationId);
  }
}
