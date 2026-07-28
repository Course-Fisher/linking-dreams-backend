export const SUPPORTED_LOCALES = ['en', 'ne'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = 'en';

export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return SUPPORTED_LOCALES.includes(value as SupportedLocale);
}

export function normalizeLocale(
  raw: string | null | undefined,
): SupportedLocale {
  if (typeof raw !== 'string' || raw.length === 0) return DEFAULT_LOCALE;
  const primary = raw.split(',')[0]?.split(';')[0]?.trim();
  if (!primary) return DEFAULT_LOCALE;
  const language = primary.split(/[-_]/)[0]?.toLowerCase();
  return isSupportedLocale(language) ? language : DEFAULT_LOCALE;
}
