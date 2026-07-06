import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { APIError } from 'better-auth';
import { Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else {
        const body = exceptionResponse as { message?: string | string[] };
        message = body.message ?? exception.message;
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
      message,
      timestamp: new Date().toISOString(),
    });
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
