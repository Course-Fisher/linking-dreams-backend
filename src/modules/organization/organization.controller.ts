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
import { AddMemberDto } from './dto/add-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { OrganizationService } from './organization.service';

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
  async addMember(
    @Req() request: Request,
    @Session() session: UserSession,
    @Body() dto: AddMemberDto,
  ) {
    return this.organizationService.addMember(
      fromNodeHeaders(request.headers),
      session.session,
      dto.email,
      dto.role,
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
