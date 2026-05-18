import { Injectable } from '@nestjs/common';
import { UserSession } from '@thallesp/nestjs-better-auth';

@Injectable()
export class AuthorizationService {
  isAdmin(session: UserSession): boolean {
    return session.user.role === 'admin';
  }

  isInstructor(session: UserSession): boolean {
    return session.user.role === 'instructor';
  }

  isStudent(session: UserSession): boolean {
    return session.user.role === 'student';
  }

  canAccessAll(session: UserSession): boolean {
    return this.isAdmin(session);
  }
}
