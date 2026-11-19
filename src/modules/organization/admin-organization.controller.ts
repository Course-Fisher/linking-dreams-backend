import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { fromNodeHeaders } from 'better-auth/node';
import { AuditAction } from '@decorators/audit-action.decorator';
import type { Request } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';
import { CreateMemberDto } from './dto/create-member.dto';
import { SuspendMemberDto } from './dto/suspend-member.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberProfileDto } from './dto/update-member-profile.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import {
  ScopeCategoryOptionsQueryDto,
  ScopeCourseOptionsQueryDto,
  ScopeInstructorOptionsQueryDto,
} from './dto/scope-options-query.dto';
import { OrganizationService } from './organization.service';
import { RoleScopeDiagnosticService } from './role-scope-diagnostic.service';

@ApiExcludeController()
@Controller('admin/organization')
export class AdminOrganizationController {
  constructor(
    private readonly organizationService: OrganizationService,
    private readonly roleScopeDiagnostic: RoleScopeDiagnosticService,
  ) {}

  @Get('members')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listMembers(@Req() request: Request, @Session() session: UserSession) {
    return this.organizationService.listMembers(
      fromNodeHeaders(request.headers),
      session.session,
    );
  }

  @Post('members')
  @AuditAction({
    resource: 'members',
    action: 'create',
    security: true,
  })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  async createMember(
    @Req() request: Request,
    @Session() session: UserSession,
    @Body() dto: CreateMemberDto,
  ) {
    return this.organizationService.createMember(
      fromNodeHeaders(request.headers),
      session.session,
      dto,
    );
  }

  @Patch('members/:memberId')
  @AuditAction({
    resource: 'members',
    action: 'role_changed',
    table: 'member',
    idParam: 'memberId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  updateMemberRole(
    @Req() request: Request,
    @Session() session: UserSession,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.organizationService.updateMemberRole(
      fromNodeHeaders(request.headers),
      session.session,
      memberId,
      dto.role,
    );
  }

  @Patch('members/:memberId/profile')
  @AuditAction({
    resource: 'members',
    action: 'profile_updated',
    table: 'member',
    idParam: 'memberId',
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  updateMemberProfile(
    @Req() request: Request,
    @Session() session: UserSession,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberProfileDto,
  ) {
    return this.organizationService.updateMemberProfile(
      fromNodeHeaders(request.headers),
      session.session,
      memberId,
      dto,
    );
  }

  @Patch('members/:memberId/suspend')
  @AuditAction({
    resource: 'members',
    action: 'suspended',
    table: 'member',
    idParam: 'memberId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  suspendMember(
    @Session() session: UserSession,
    @Param('memberId') memberId: string,
    @Body() dto: SuspendMemberDto,
  ) {
    return this.organizationService.setMemberSuspended(
      session.session,
      memberId,
      dto.suspended,
    );
  }

  @Delete('members/:memberId')
  @AuditAction({
    resource: 'members',
    action: 'removed',
    table: 'member',
    idParam: 'memberId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  removeMember(
    @Req() request: Request,
    @Session() session: UserSession,
    @Param('memberId') memberId: string,
  ) {
    return this.organizationService.removeMember(
      fromNodeHeaders(request.headers),
      session.session,
      memberId,
    );
  }

  @Post('invitations')
  @AuditAction({ resource: 'invitations', action: 'sent', security: true })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  inviteMember(
    @Req() request: Request,
    @Session() session: UserSession,
    @Body() dto: InviteMemberDto,
  ) {
    return this.organizationService.inviteMember(
      fromNodeHeaders(request.headers),
      session.session,
      dto,
    );
  }

  @Get('invitations')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listInvitations(@Req() request: Request, @Session() session: UserSession) {
    return this.organizationService.listInvitations(
      fromNodeHeaders(request.headers),
      session.session,
    );
  }

  @Delete('invitations/:invitationId')
  @AuditAction({
    resource: 'invitations',
    action: 'cancelled',
    idParam: 'invitationId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  cancelInvitation(
    @Req() request: Request,
    @Param('invitationId') invitationId: string,
  ) {
    return this.organizationService.cancelInvitation(
      fromNodeHeaders(request.headers),
      invitationId,
    );
  }

  @Get('scope-options/categories')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  listScopeCategoryOptions(
    @Session() session: UserSession,
    @Query() query: ScopeCategoryOptionsQueryDto,
  ) {
    return this.organizationService.listScopeCategoryOptions(session, query);
  }

  @Get('scope-options/instructors')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  listScopeInstructorOptions(
    @Session() session: UserSession,
    @Query() query: ScopeInstructorOptionsQueryDto,
  ) {
    return this.organizationService.listScopeInstructorOptions(session, query);
  }

  @Get('scope-options/courses')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  listScopeCourseOptions(
    @Session() session: UserSession,
    @Query() query: ScopeCourseOptionsQueryDto,
  ) {
    return this.organizationService.listScopeCourseOptions(session, query);
  }

  @Get('roles')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listRoles(@Req() request: Request, @Session() session: UserSession) {
    return this.organizationService.listRoles(
      fromNodeHeaders(request.headers),
      session.session,
    );
  }

  @Get('roles/:roleId/scope-diagnostic')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  diagnoseRoleScope(
    @Session() session: UserSession,
    @Param('roleId') roleId: string,
  ) {
    return this.roleScopeDiagnostic.diagnose(session.session, roleId);
  }

  @Post('roles')
  @AuditAction({
    resource: 'roles',
    action: 'create',
    table: 'organizationRole',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  createRole(
    @Req() request: Request,
    @Session() session: UserSession,
    @Body() dto: CreateRoleDto,
  ) {
    return this.organizationService.createRole(
      fromNodeHeaders(request.headers),
      session.session,
      dto.name,
      dto.permission,
      dto.scope,
    );
  }

  @Patch('roles/:roleId')
  @AuditAction({
    resource: 'roles',
    action: 'update',
    table: 'organizationRole',
    idParam: 'roleId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  updateRole(
    @Req() request: Request,
    @Session() session: UserSession,
    @Param('roleId') roleId: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.organizationService.updateRole(
      fromNodeHeaders(request.headers),
      session.session,
      roleId,
      dto.permission,
      dto.scope,
    );
  }

  @Delete('roles/:roleId')
  @AuditAction({
    resource: 'roles',
    action: 'delete',
    table: 'organizationRole',
    idParam: 'roleId',
    security: true,
  })
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  deleteRole(
    @Req() request: Request,
    @Session() session: UserSession,
    @Param('roleId') roleId: string,
  ) {
    return this.organizationService.deleteRole(
      fromNodeHeaders(request.headers),
      session.session,
      roleId,
    );
  }
}
