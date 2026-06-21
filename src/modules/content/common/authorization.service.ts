import { Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';

function getActiveOrganizationKind(session: UserSession): unknown {
  return (session.session as Record<string, unknown>).activeOrganizationKind;
}

@Injectable()
export class AuthorizationService {
  isAdmin(session: UserSession): boolean {
    return getActiveOrganizationKind(session) === 'platform';
  }

  isInstructor(session: UserSession): boolean {
    return getActiveOrganizationKind(session) === 'instructor';
  }

  canAccessAll(session: UserSession): boolean {
    return this.isAdmin(session);
  }
}
