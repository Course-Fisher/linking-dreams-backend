import { Controller, Get, Query, Session } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  MemberHasPermission,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ActivityQueryDto } from './dto/activity-query.dto';
import { ActivityService } from './activity.service';

@ApiExcludeController()
@Controller('organization/activity')
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get()
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  list(@Session() session: UserSession, @Query() query: ActivityQueryDto) {
    const organizationId = this.activityService.assertOrganization(
      session.session.activeOrganizationId,
    );
    return this.activityService.list(organizationId, session.user.id, query);
  }

  @Get('filters')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  filters(@Session() session: UserSession) {
    const organizationId = this.activityService.assertOrganization(
      session.session.activeOrganizationId,
    );
    return this.activityService.filterOptions(organizationId);
  }
}
