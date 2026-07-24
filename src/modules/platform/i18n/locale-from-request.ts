import type { Request } from 'express';
import { DEFAULT_LOCALE } from './i18n.service';

export function localeFromRequest(request: Request | undefined): string {
  const header = request?.headers?.['accept-language'];
  if (typeof header !== 'string' || header.length === 0) return DEFAULT_LOCALE;
  const primary = header.split(',')[0]?.split(';')[0]?.trim();
  if (!primary) return DEFAULT_LOCALE;
  return primary.split('-')[0].toLowerCase() || DEFAULT_LOCALE;
}
