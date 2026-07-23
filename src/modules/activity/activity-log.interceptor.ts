import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import type { Request, Response } from 'express';
import { ActivityService } from './activity.service';

const MEMBER_HAS_PERMISSION = 'MEMBER_HAS_PERMISSION';

const AUDITED_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

const REDACTED_KEYS = [
  'password',
  'newpassword',
  'currentpassword',
  'token',
  'secret',
  'otp',
  'code',
  'apikey',
  'authorization',
];

interface PermissionMetadata {
  permissions?: Record<string, string[]>;
}

interface SessionedRequest extends Request {
  session?: {
    user?: { id?: string; name?: string; email?: string };
    session?: { activeOrganizationId?: string };
  };
}

function routePattern(request: Request): string {
  const route: unknown = (request as { route?: unknown }).route;
  if (route && typeof route === 'object' && 'path' in route) {
    const path = (route as { path?: unknown }).path;
    if (typeof path === 'string') return path;
  }
  return request.url;
}

@Injectable()
export class ActivityLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ActivityLogInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly activityService: ActivityService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const request = context.switchToHttp().getRequest<SessionedRequest>();
    if (!AUDITED_METHODS.has(request.method)) return next.handle();

    const metadata = this.reflector.getAllAndOverride<PermissionMetadata>(
      MEMBER_HAS_PERMISSION,
      [context.getHandler(), context.getClass()],
    );

    const entry = metadata?.permissions
      ? Object.entries(metadata.permissions)[0]
      : undefined;
    if (!entry) return next.handle();

    const [resource, actions] = entry;

    return next.handle().pipe(
      tap({
        next: () => {
          const response = context.switchToHttp().getResponse<Response>();
          void this.record(
            request,
            resource,
            actions?.[0],
            response.statusCode,
          );
        },
      }),
    );
  }

  private async record(
    request: SessionedRequest,
    resource: string,
    action: string | undefined,
    statusCode: number,
  ): Promise<void> {
    const organizationId = request.session?.session?.activeOrganizationId;
    if (!organizationId) return;

    try {
      await this.activityService.record({
        organizationId,
        actorId: request.session?.user?.id,
        actorName: request.session?.user?.name,
        actorEmail: request.session?.user?.email,
        resource,
        action: action ?? request.method.toLowerCase(),
        entityId: this.extractEntityId(request.params),
        method: request.method,
        path: routePattern(request),
        statusCode,
        ipAddress: request.ip,
        userAgent: request.get('user-agent') ?? undefined,
        metadata: {
          params: request.params,
          body: this.redact(request.body),
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to record activity for ${request.method} ${request.url}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private extractEntityId(
    params: Record<string, string | string[]> | undefined,
  ): string | undefined {
    if (!params) return undefined;
    const preferred = params.id ?? params.roleId ?? params.memberId;
    if (preferred) return String(preferred);
    const first = Object.values(params)[0];
    return first ? String(first) : undefined;
  }

  private redact(body: unknown): Record<string, unknown> | undefined {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return undefined;
    }
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(
      body as Record<string, unknown>,
    )) {
      out[key] = REDACTED_KEYS.some((needle) =>
        key.toLowerCase().includes(needle),
      )
        ? '[redacted]'
        : this.summarize(value);
    }
    return out;
  }

  private summarize(value: unknown): unknown {
    if (typeof value === 'string') {
      return value.length > 200 ? `${value.slice(0, 200)}…` : value;
    }
    if (Array.isArray(value)) return `[${value.length} items]`;
    if (value && typeof value === 'object') return '[object]';
    return value;
  }
}
