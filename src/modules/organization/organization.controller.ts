import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  MemberHasPermission,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateMemberDto } from './dto/create-member.dto';
import { SuspendMemberDto } from './dto/suspend-member.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberProfileDto } from './dto/update-member-profile.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { OrganizationService } from './organization.service';

@ApiExcludeController()
@Controller('organization')
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Get('me')
  getCurrentOrganization(
    @Req() request: Request,
    @Session() session: UserSession,
  ) {
    return this.organizationService.getCurrentOrganization(
      fromNodeHeaders(request.headers),
      session.session,
    );
  }

  @Get('members')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listMembers(@Req() request: Request, @Session() session: UserSession) {
    return this.organizationService.listMembers(
      fromNodeHeaders(request.headers),
      session.session,
    );
  }

  @Post('members')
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

  @Post('invitations/accept')
  acceptInvitation(@Req() request: Request, @Body() dto: AcceptInvitationDto) {
    return this.organizationService.acceptInvitation(
      fromNodeHeaders(request.headers),
      dto.invitationId,
    );
  }

  @Delete('invitations/:invitationId')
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

  @Get('roles')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listRoles(@Req() request: Request, @Session() session: UserSession) {
    return this.organizationService.listRoles(
      fromNodeHeaders(request.headers),
      session.session,
    );
  }

  @Post('roles')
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
      dto.scopes,
    );
  }

  @Patch('roles/:roleId')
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
      dto.scopes,
    );
  }

  @Delete('roles/:roleId')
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
