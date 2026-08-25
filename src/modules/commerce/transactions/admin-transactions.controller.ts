import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';

import { RequirePermission } from '@decorators/require-permission.decorator';
import { AuthorizationService } from '@shared/authorization.service';
import { MemberScopeService } from '@shared/member-scope.service';
import { PermissionGuard } from '@shared/permission.guard';
import { TransactionsService } from './transactions.service';
import { TransactionsQueryDto } from './dto/transactions-query.dto';
import { ReviewTransactionDto } from './dto/review-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('admin/transactions')
@UseGuards(PermissionGuard)
export class AdminTransactionsController {
  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly authorizationService: AuthorizationService,
    private readonly memberScope: MemberScopeService,
  ) {}

  @ApiExcludeEndpoint()
  @Get()
  @RequirePermission({ transactions: ['read'] })
  async findAll(
    @Session() session: UserSession,
    @Query() query: TransactionsQueryDto,
  ) {
    const params = { ...query, page: query.page ?? 1 };
    if (this.authorizationService.isAdmin(session)) {
      return this.transactionsService.findAllForAdmin({
        ...params,
        scopedCourseIds: this.memberScope.courseIdsWhere(
          await this.memberScope.courseCondition(session),
        ),
      });
    }
    return this.transactionsService.findAllForInstructor(session, params);
  }

  @ApiExcludeEndpoint()
  @Get(':id')
  @RequirePermission({ transactions: ['read'] })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Session() session: UserSession,
  ) {
    if (this.authorizationService.isAdmin(session)) {
      return this.transactionsService.findOneForAdmin(id);
    }
    return this.transactionsService.findOneForInstructor(id, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id')
  @RequirePermission({ transactions: ['update'] })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.update(id, dto, session);
  }

  @ApiExcludeEndpoint()
  @Patch(':id/review')
  @RequirePermission({ transactions: ['update'] })
  async review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewTransactionDto,
    @Session() session: UserSession,
  ) {
    return this.transactionsService.reviewTransaction(id, session, dto);
  }
}
