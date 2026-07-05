import type { ExecutionContext } from '@nestjs/common';

interface ContextOptions {
  handler?: (...args: any[]) => unknown;
  controller?: new (...args: any[]) => unknown;
  request?: Record<string, unknown>;
}

export function buildExecutionContext(options: ContextOptions = {}) {
  const request = options.request ?? {};
  const handler = options.handler ?? function handler() {};
  const controller = options.controller ?? class TestController {};

  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
    }),
  } as unknown as ExecutionContext;
}
