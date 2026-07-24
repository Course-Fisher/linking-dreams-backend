import { beforeAll, describe, expect, mock, test } from 'bun:test';
import {
  BadRequestException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { APIError } from 'better-auth';

import { AllExceptionsFilter } from '@filters/http-exception.filter';

function run(exception: unknown, filter = new AllExceptionsFilter()) {
  const json = mock((_body: unknown) => undefined);
  const status = mock((_code: number) => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ headers: {} }),
    }),
  };
  filter.catch(exception, host as never);
  return {
    status: status.mock.calls[0]?.[0],
    body: json.mock.calls[0]?.[0] as {
      statusCode: number;
      message: string | string[];
      timestamp: string;
    },
  };
}

describe('AllExceptionsFilter', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  test('keeps the status and message of http exceptions', () => {
    const { status, body } = run(new NotFoundException('Course not found'));
    expect(status).toBe(HttpStatus.NOT_FOUND);
    expect(body.statusCode).toBe(404);
    expect(body.message).toBe('Course not found');
  });

  test('passes validation message arrays through', () => {
    const { status, body } = run(
      new BadRequestException(['page must not be less than 1']),
    );
    expect(status).toBe(400);
    expect(body.message).toEqual(['page must not be less than 1']);
  });

  test('hides the details of unexpected errors', () => {
    const { status, body } = run(new Error('connection reset'));
    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
  });

  test('handles thrown non error values', () => {
    const { status, body } = run('boom');
    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
  });

  test('maps better-auth errors to their own status', () => {
    const { status, body } = run(
      new APIError('UNAUTHORIZED', { message: 'Invalid session' }),
    );
    expect(status).toBe(401);
    expect(body.message).toBe('Invalid session');
  });

  test('stamps the response with an ISO timestamp', () => {
    const { body } = run(new NotFoundException());
    expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
  });

  test('translates messages when an i18n service is provided', () => {
    const i18n = {
      translateCached: (locale: string, value: string) => `${locale}:${value}`,
    };
    const filter = new AllExceptionsFilter(i18n as never);
    const { body } = run(new NotFoundException('Course not found'), filter);
    expect(body.message).toMatch(/:Course not found$/);
  });
});
