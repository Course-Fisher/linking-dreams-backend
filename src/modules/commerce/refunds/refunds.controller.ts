import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { PermissionGuard } from '@shared/permission.guard';
import { RefundsService } from './refunds.service';
import { CreateRefundRequestDto } from './dto/create-refund-request.dto';
import { RefundsQueryDto } from './dto/refunds-query.dto';
import { ReviewRefundDto } from './dto/review-refund.dto';

@ApiTags('Refunds')
@ApiBearerAuth()
@Controller('refunds')
@UseGuards(PermissionGuard)
export class RefundsController {
  constructor(
    private readonly refundsService: RefundsService,
    private readonly authorizationService: AuthorizationService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @Post()
  create(@Body() dto: CreateRefundRequestDto, @Session() session: UserSession) {
    return this.refundsService.createRequest(dto, session);
  }

  @ApiExcludeEndpoint()
  @Get()
  @RequirePermission({ refunds: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: RefundsQueryDto,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.refundsService.findAllForAdmin({
        ...query,
        scopedTransactionIds: this.memberScope.transactionIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
    }
    return this.refundsService.findAllForInstructor(session, query);
  }

  @ApiExcludeEndpoint()
  @Get(':id')
  @RequirePermission({ refunds: ['read'] })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.refundsService.findOneForAdmin(id);
    }
    return this.refundsService.findOneForInstructor(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id/review')
  @RequirePermission({ refunds: ['update'] })
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewRefundDto,
    @Session() session: UserSession,
  ) {
    return this.refundsService.review(id, dto, session);
  }
}
