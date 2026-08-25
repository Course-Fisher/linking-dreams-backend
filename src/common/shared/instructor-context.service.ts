import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';

import { AuthorizationService } from './authorization.service';

@Injectable()
export class InstructorContextService {
  constructor(private readonly authorizationService: AuthorizationService) {}

  tryResolveInstructorId(session: UserSession): string | null {
    return this.authorizationService.isAdmin(session) ? null : session.user.id;
  }

  resolveInstructorId(session: UserSession): string {
    const instructorId = this.tryResolveInstructorId(session);
    if (!instructorId) {
      throw new ForbiddenException('No instructor context');
    }
    return instructorId;
  }
}
