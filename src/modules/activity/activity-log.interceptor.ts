import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { APIError } from 'better-auth';
import { Reflector } from '@nestjs/core';
import { catchError, Observable, tap, throwError } from 'rxjs';
import type { Request, Response } from 'express';

import {
  AUDIT_ACTION_KEY,
  type AuditActionMeta,
} from '@decorators/audit-action.decorator';
import { ActivityService } from './activity.service';
import { AuditSnapshotService } from './audit-snapshot.service';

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

interface AuditPlan {
  resource: string;
  action: string;
  table?: AuditActionMeta['table'];
  idParam?: string;
  courseFrom?: string;
  security: boolean;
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
    private readonly snapshots: AuditSnapshotService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const request = context.switchToHttp().getRequest<SessionedRequest>();
    if (!AUDITED_METHODS.has(request.method)) return next.handle();

    const plan = this.plan(context, request);
    if (!plan) return next.handle();

    const before = plan.table
      ? this.snapshots.snapshot(
          plan.table,
          this.entityId(request.params, plan.idParam),
        )
      : Promise.resolve(undefined);

    return next.handle().pipe(
      tap({
        next: (body) => {
          const response = context.switchToHttp().getResponse<Response>();
          void this.record(request, plan, response.statusCode, before, body);
        },
      }),
      catchError((error: unknown) => {
        void this.record(request, plan, statusOf(error), before, undefined);
        return throwError(() => error);
      }),
    );
  }

  private plan(
    context: ExecutionContext,
    request: SessionedRequest,
  ): AuditPlan | undefined {
    const declared = this.reflector.getAllAndOverride<
      AuditActionMeta | undefined
    >(AUDIT_ACTION_KEY, [context.getHandler(), context.getClass()]);

    if (declared) {
      return {
        resource: declared.resource,
        action: declared.action,
        table: declared.table,
        idParam: declared.idParam,
        courseFrom: declared.courseFrom,
        security: declared.security ?? false,
      };
    }

    const metadata = this.reflector.getAllAndOverride<PermissionMetadata>(
      MEMBER_HAS_PERMISSION,
      [context.getHandler(), context.getClass()],
    );
    const entry = metadata?.permissions
      ? Object.entries(metadata.permissions)[0]
      : undefined;
    if (!entry) return undefined;

    const [resource, actions] = entry;
    return {
      resource,
      action: actions?.[0] ?? request.method.toLowerCase(),
      security: false,
    };
  }

  private async record(
    request: SessionedRequest,
    plan: AuditPlan,
    statusCode: number,
    beforePromise: Promise<Record<string, unknown> | undefined>,
    responseBody: unknown,
  ): Promise<void> {
    const organizationId = request.session?.session?.activeOrganizationId;
    if (!organizationId) return;

    try {
      const before = await beforePromise;

      const entityId =
        this.entityId(request.params, plan.idParam) ??
        idFromResponse(responseBody);

      const succeeded = statusCode < 400;
      const table = plan.table;
      const after =
        table && succeeded
          ? await this.snapshots.snapshot(table, entityId)
          : undefined;

      const diff = table && succeeded ? this.snapshots.diff(before, after) : {};

      await this.activityService.record({
        organizationId,
        actorId: request.session?.user?.id,
        actorName: request.session?.user?.name,
        actorEmail: request.session?.user?.email,
        actorRole: await this.activityService.roleAtTheTime(
          organizationId,
          request.session?.user?.id,
        ),
        resource: plan.resource,
        action: plan.action,
        entityId: entityId === undefined ? undefined : String(entityId),
        courseId: this.courseId(plan, request.params, before ?? after),
        isSecurityEvent: plan.security,
        method: request.method,
        path: routePattern(request),
        statusCode,
        ipAddress: request.ip,
        userAgent: request.get('user-agent') ?? undefined,
        ...diff,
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

  private entityId(
    params: Record<string, string | string[]> | undefined,
    idParam?: string,
  ): string | undefined {
    if (!params) return undefined;
    if (idParam) {
      const named = params[idParam];
      return named === undefined ? undefined : String(named);
    }
    const preferred = params.id ?? params.roleId ?? params.memberId;
    if (preferred) return String(preferred);
    const first = Object.values(params)[0];
    return first ? String(first) : undefined;
  }

  private courseId(
    plan: AuditPlan,
    params: Record<string, string | string[]> | undefined,
    entity: Record<string, unknown> | undefined,
  ): number | undefined {
    if (!plan.courseFrom) return undefined;

    const [source, key] = plan.courseFrom.split('.');
    const raw = source === 'params' ? params?.[key ?? ''] : entity?.[key ?? ''];

    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private redact(body: unknown): Record<string, unknown> | undefined {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return undefined;
    }
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(
      body as Record<string, unknown>,
    )) {
      out[key] = this.isSecretKey(key) ? '[redacted]' : this.summarize(value);
    }
    return out;
  }

  private isSecretKey(key: string): boolean {
    return REDACTED_KEYS.some((needle) => key.toLowerCase().includes(needle));
  }

  private summarize(value: unknown, depth = 0): unknown {
    if (typeof value === 'string') {
      return value.length > 200 ? `${value.slice(0, 200)}…` : value;
    }
    if (Array.isArray(value)) return `[${value.length} items]`;
    if (value && typeof value === 'object') {
      if (depth >= 1) return '[object]';
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(
          ([key, nested]) => [
            key,
            this.isSecretKey(key)
              ? '[redacted]'
              : this.summarize(nested, depth + 1),
          ],
        ),
      );
    }
    return value;
  }
}

function statusOf(error: unknown): number {
  if (error instanceof HttpException) return error.getStatus();
  if (error instanceof APIError) return error.statusCode;

  if (error && typeof error === 'object') {
    const status = (error as { statusCode?: unknown }).statusCode;
    if (typeof status === 'number') return status;
  }
  return 500;
}

function idFromResponse(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const id: unknown = (body as { id?: unknown }).id;
  if (typeof id === 'string') return id;
  if (typeof id === 'number') return String(id);
  return undefined;
}
