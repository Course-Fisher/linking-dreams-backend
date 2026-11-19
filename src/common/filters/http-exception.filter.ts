import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { APIError } from 'better-auth';
import type { Request, Response } from 'express';
import { I18nService } from '@modules/platform/i18n/i18n.service';
import { localeFromRequest } from '@modules/platform/i18n/locale-from-request';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly i18nService?: I18nService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else {
        const body = exceptionResponse as {
          message?: string | string[];
          code?: string;
        };
        message = body.message ?? exception.message;
        code = body.code;
      }
    } else if (exception instanceof APIError) {
      status = exception.statusCode;
      message = exception.body?.message ?? exception.message;
    }

    if (
      !(exception instanceof HttpException) &&
      !(exception instanceof APIError)
    ) {
      const stack = exception instanceof Error ? exception.stack : undefined;
      const cause =
        exception instanceof Error && exception.cause instanceof Error
          ? ` | caused by: ${exception.cause.message}`
          : '';
      this.logger.error(
        `Unhandled exception: ${this.describe(exception)}${cause}`,
        stack,
      );
    }

    response.status(status).json({
      statusCode: status,
      message: this.localize(message, request),
      ...(code ? { code } : {}),
      timestamp: new Date().toISOString(),
    });
  }

  private localize(
    message: string | string[],
    request: Request | undefined,
  ): string | string[] {
    if (!this.i18nService) return message;
    const locale = localeFromRequest(request);
    const translate = (value: string) =>
      this.i18nService?.translateCached(locale, value) ?? value;
    return Array.isArray(message) ? message.map(translate) : translate(message);
  }

  private describe(exception: unknown): string {
    if (exception instanceof Error) return exception.message;
    try {
      return typeof exception === 'string'
        ? exception
        : JSON.stringify(exception);
    } catch {
      return String(exception);
    }
  }
}
