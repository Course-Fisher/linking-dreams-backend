import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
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

  @Post('invitations/accept')
  acceptInvitation(@Req() request: Request, @Body() dto: AcceptInvitationDto) {
    return this.organizationService.acceptInvitation(
      fromNodeHeaders(request.headers),
      dto.invitationId,
    );
  }
}
