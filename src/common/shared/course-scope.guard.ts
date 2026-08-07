import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserSession } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';

import {
  SCOPE_CHECK_KEY,
  ScopeCheckMeta,
} from '@decorators/course-scope.decorator';
import { MemberScopeService } from './member-scope.service';

interface RequestWithSession extends Request {
  session: UserSession;
}

@Injectable()
export class CourseScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly memberScope: MemberScopeService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<ScopeCheckMeta | undefined>(
      SCOPE_CHECK_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!meta) return true;

    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const session = request.session;
    if (!session) return true;

    const id = Number(request.params[meta.paramName]);
    if (!Number.isInteger(id)) return true;

    const condition = await this.memberScope.courseCondition(session);
    if (!condition) return true;

    const courseId = await this.memberScope.resolveCourseId(meta.kind, id);
    if (courseId === null) return true;

    try {
      await this.memberScope.assertCoursesInScope(session, [courseId]);
    } catch (error) {
      if (meta.onDenied === 'notFound') throw new NotFoundException();
      throw error;
    }

    return true;
  }
}
