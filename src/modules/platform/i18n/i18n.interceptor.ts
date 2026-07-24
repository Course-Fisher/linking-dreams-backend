import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { map, Observable } from 'rxjs';
import { I18nService } from './i18n.service';
import { localeFromRequest } from './locale-from-request';

@Injectable()
export class I18nInterceptor implements NestInterceptor {
  constructor(private readonly i18nService: I18nService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const request = context.switchToHttp().getRequest<Request>();
    const locale = localeFromRequest(request);

    void this.i18nService.preload(locale);

    return next.handle().pipe(
      map((body: unknown) => {
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return body;
        }
        const record = body as Record<string, unknown>;
        if (typeof record.message !== 'string') return body;

        const translated = this.i18nService.translateCached(
          locale,
          record.message,
        );
        return translated ? { ...record, message: translated } : body;
      }),
    );
  }
}
