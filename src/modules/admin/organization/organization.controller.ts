import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { MemberHasPermission, Roles } from '@thallesp/nestjs-better-auth';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import { DATABASE_CONNECTION } from '../../../common/database/database-connection';
import { schema } from '../../../common/database/schema';
import { AddMemberDto } from './dto/add-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { OrganizationService } from './organization.service';

@Controller('admin/organization')
@Roles(['admin'])
export class OrganizationController {
  constructor(
    private readonly organizationService: OrganizationService,
    @Inject(DATABASE_CONNECTION)
    private readonly database: NodePgDatabase<typeof schema>,
  ) {}

  @Get('members')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listMembers(@Req() request: Request) {
    return this.organizationService.listMembers(
      fromNodeHeaders(request.headers),
    );
  }

  @Post('members')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  async addMember(@Req() request: Request, @Body() dto: AddMemberDto) {
    const existing = await this.database.query.user.findFirst({
      where: eq(schema.user.email, dto.email),
    });
    if (!existing) {
      throw new NotFoundException(
        `No user found with email ${dto.email}. Ask them to sign up first.`,
      );
    }
    return this.organizationService.addMember(
      fromNodeHeaders(request.headers),
      existing.id,
      dto.role,
    );
  }

  @Patch('members/:memberId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  updateMemberRole(
    @Req() request: Request,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.organizationService.updateMemberRole(
      fromNodeHeaders(request.headers),
      memberId,
      dto.role,
    );
  }

  @Delete('members/:memberId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  removeMember(
    @Req() request: Request,
    @Param('memberId') memberId: string,
  ) {
    return this.organizationService.removeMember(
      fromNodeHeaders(request.headers),
      memberId,
    );
  }

  @Get('roles')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listRoles(@Req() request: Request) {
    return this.organizationService.listRoles(
      fromNodeHeaders(request.headers),
    );
  }

  @Post('roles')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  createRole(@Req() request: Request, @Body() dto: CreateRoleDto) {
    return this.organizationService.createRole(
      fromNodeHeaders(request.headers),
      dto.name,
      dto.permission,
    );
  }

  @Patch('roles/:roleId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  updateRole(
    @Req() request: Request,
    @Param('roleId') roleId: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.organizationService.updateRole(
      fromNodeHeaders(request.headers),
      roleId,
      dto.permission,
    );
  }

  @Delete('roles/:roleId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  deleteRole(@Req() request: Request, @Param('roleId') roleId: string) {
    return this.organizationService.deleteRole(
      fromNodeHeaders(request.headers),
      roleId,
    );
  }
}
