import type { Request } from 'express';
import { normalizeLocale, type SupportedLocale } from './locales';

export function localeFromRequest(
  request: Request | undefined,
): SupportedLocale {
  const header = request?.headers?.['accept-language'];
  return normalizeLocale(typeof header === 'string' ? header : undefined);
}
