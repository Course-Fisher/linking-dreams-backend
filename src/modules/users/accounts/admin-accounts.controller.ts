import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';

import { AuditAction } from '@decorators/audit-action.decorator';
import { AccountsService } from './accounts.service';
import { SetAccountBannedDto } from './dto/set-account-banned.dto';
import { SetPasswordDto } from './dto/set-password.dto';

@ApiExcludeController()
@Controller('admin/students')
export class StudentAccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get(':userId/account/sessions')
  @MemberHasPermission({ permissions: { students: ['manage_account'] } })
  listSessions(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.listSessions(session, userId, 'student');
  }

  @Post(':userId/account/password')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @AuditAction({
    resource: 'students',
    action: 'password_reset',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { students: ['manage_account'] } })
  setPassword(
    @Session() session: UserSession,
    @Param('userId') userId: string,
    @Body() dto: SetPasswordDto,
  ) {
    return this.accountsService.setPassword(
      session,
      userId,
      'student',
      dto.newPassword,
    );
  }

  @Patch(':userId/account/ban')
  @AuditAction({
    resource: 'students',
    action: 'account_blocked',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { students: ['manage_account'] } })
  setBanned(
    @Session() session: UserSession,
    @Param('userId') userId: string,
    @Body() dto: SetAccountBannedDto,
  ) {
    return this.accountsService.setBanned(
      session,
      userId,
      'student',
      dto.banned,
      {
        reason: dto.reason,
        expiresInDays: dto.expiresInDays,
      },
    );
  }

  @Post(':userId/account/revoke-sessions')
  @AuditAction({
    resource: 'students',
    action: 'sessions_revoked',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { students: ['manage_account'] } })
  revokeSessions(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.revokeSessions(session, userId, 'student');
  }

  @Delete(':userId/account')
  @AuditAction({
    resource: 'students',
    action: 'account_deleted',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { students: ['manage_account'] } })
  deleteAccount(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.deleteAccount(session, userId, 'student');
  }
}

@ApiExcludeController()
@Controller('admin/instructors')
export class InstructorAccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get(':userId/account/sessions')
  @MemberHasPermission({ permissions: { instructors: ['manage_account'] } })
  listSessions(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.listSessions(session, userId, 'instructor');
  }

  @Post(':userId/account/password')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @AuditAction({
    resource: 'instructors',
    action: 'password_reset',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { instructors: ['manage_account'] } })
  setPassword(
    @Session() session: UserSession,
    @Param('userId') userId: string,
    @Body() dto: SetPasswordDto,
  ) {
    return this.accountsService.setPassword(
      session,
      userId,
      'instructor',
      dto.newPassword,
    );
  }

  @Patch(':userId/account/ban')
  @AuditAction({
    resource: 'instructors',
    action: 'account_blocked',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { instructors: ['manage_account'] } })
  setBanned(
    @Session() session: UserSession,
    @Param('userId') userId: string,
    @Body() dto: SetAccountBannedDto,
  ) {
    return this.accountsService.setBanned(
      session,
      userId,
      'instructor',
      dto.banned,
      { reason: dto.reason, expiresInDays: dto.expiresInDays },
    );
  }

  @Post(':userId/account/revoke-sessions')
  @AuditAction({
    resource: 'instructors',
    action: 'sessions_revoked',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { instructors: ['manage_account'] } })
  revokeSessions(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.revokeSessions(session, userId, 'instructor');
  }

  @Delete(':userId/account')
  @AuditAction({
    resource: 'instructors',
    action: 'account_deleted',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { instructors: ['manage_account'] } })
  deleteAccount(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.deleteAccount(session, userId, 'instructor');
  }
}

@ApiExcludeController()
@Controller('admin/organization/accounts')
export class MemberAccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get(':userId/sessions')
  @MemberHasPermission({ permissions: { organization: ['manage_account'] } })
  listSessions(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.listSessions(session, userId, 'member');
  }

  @Post(':userId/password')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @AuditAction({
    resource: 'members',
    action: 'password_reset',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage_account'] } })
  setPassword(
    @Session() session: UserSession,
    @Param('userId') userId: string,
    @Body() dto: SetPasswordDto,
  ) {
    return this.accountsService.setPassword(
      session,
      userId,
      'member',
      dto.newPassword,
    );
  }

  @Post(':userId/revoke-sessions')
  @AuditAction({
    resource: 'members',
    action: 'sessions_revoked',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage_account'] } })
  revokeSessions(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.revokeSessions(session, userId, 'member');
  }

  @Delete(':userId')
  @AuditAction({
    resource: 'members',
    action: 'account_deleted',
    idParam: 'userId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage_account'] } })
  deleteAccount(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.accountsService.deleteAccount(session, userId, 'member');
  }
}
