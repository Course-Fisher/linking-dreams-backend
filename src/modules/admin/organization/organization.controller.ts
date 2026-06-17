import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { MemberHasPermission, Roles } from '@thallesp/nestjs-better-auth';
import { Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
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
  listMembers() {
    return this.organizationService.listMembers();
  }

  @Post('members')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  async addMember(@Body() dto: AddMemberDto) {
    const existing = await this.database.query.user.findFirst({
      where: eq(schema.user.email, dto.email),
    });
    if (!existing) {
      throw new NotFoundException(
        `No user found with email ${dto.email}. Ask them to sign up first.`,
      );
    }
    return this.organizationService.addMember(existing.id, dto.role);
  }

  @Patch('members/:memberId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  updateMemberRole(
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.organizationService.updateMemberRole(memberId, dto.role);
  }

  @Delete('members/:memberId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  removeMember(@Param('memberId') memberId: string) {
    return this.organizationService.removeMember(memberId);
  }

  @Get('roles')
  @MemberHasPermission({ permissions: { organization: ['read'] } })
  listRoles() {
    return this.organizationService.listRoles();
  }

  @Post('roles')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  createRole(@Body() dto: CreateRoleDto) {
    return this.organizationService.createRole(dto.name, dto.permission);
  }

  @Patch('roles/:roleId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  updateRole(@Param('roleId') roleId: string, @Body() dto: UpdateRoleDto) {
    return this.organizationService.updateRole(roleId, dto.permission);
  }

  @Delete('roles/:roleId')
  @MemberHasPermission({ permissions: { organization: ['manage'] } })
  deleteRole(@Param('roleId') roleId: string) {
    return this.organizationService.deleteRole(roleId);
  }
}
