import { Controller, Get, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ApiExcludeController } from '@nestjs/swagger';

import { MemberScopeService } from '@shared/member-scope.service';
import { CourseModulesService } from './course-modules.service';
import { OfferResponsesQueryDto } from './dto/offer-responses-query.dto';

@ApiExcludeController()
@Controller('admin/offer-responses')
export class AdminOfferResponsesController {
  constructor(
    private readonly courseModulesService: CourseModulesService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Get()
  @MemberHasPermission({ permissions: { module_offers: ['read'] } })
  async findAll(
    @Session() session: UserSession,
    @Query() query: OfferResponsesQueryDto,
  ) {
    return this.courseModulesService.findOfferResponses({
      ...query,
      scopedCourseIds: this.memberScope.courseIdsWhere(
        await this.memberScope.courseCondition(session),
      ),
    });
  }
}
