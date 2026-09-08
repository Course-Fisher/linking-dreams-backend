import type { ConfigService } from '@nestjs/config';

export function buildSocialProviders(config: ConfigService) {
  const clientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
  const mobileClientId = config.get<string>('GOOGLE_MOBILE_CLIENT_ID')?.trim();

  return {
    google: {
      clientId,
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      idTokenVerification: {
        audience: mobileClientId ? [clientId, mobileClientId] : [clientId],
      },
    },
  };
}
