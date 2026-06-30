import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserSession } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';

import {
  OWNERSHIP_CHECK_KEY,
  OwnershipCheckMeta,
} from '../decorators/course-ownership.decorator';
import { CourseOwnershipService } from './course-ownership.service';

interface RequestWithSession extends Request {
  session: UserSession;
}

@Injectable()
export class CourseOwnershipGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly courseOwnership: CourseOwnershipService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.get<OwnershipCheckMeta | undefined>(
      OWNERSHIP_CHECK_KEY,
      context.getHandler(),
    );
    if (!meta) return true;

    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const id = Number(request.params[meta.paramName]);
    const session = request.session;

    if (meta.kind === 'course') {
      await this.courseOwnership.assertCourseOwnership(id, session);
    } else {
      await this.courseOwnership.assertSectionOwnership(id, session);
    }

    return true;
  }
}
