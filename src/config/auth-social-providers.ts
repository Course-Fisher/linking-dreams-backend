import type { ConfigService } from '@nestjs/config';

export function buildSocialProviders(config: ConfigService) {
  return {
    google: {
      clientId: config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      idTokenVerification: {
        audience: [
          config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
          '881310562687-qnro9uh0vsqqseqt3q11141jj0ij435d.apps.googleusercontent.com',
        ],
      },
    },
    facebook: {
      clientId: config.getOrThrow<string>('FACEBOOK_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('FACEBOOK_CLIENT_SECRET'),
    },
    apple: {
      clientId: config.getOrThrow<string>('APPLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('APPLE_CLIENT_SECRET'),
      idTokenVerification: {
        audience: [
          config.getOrThrow<string>('APPLE_CLIENT_ID'),
          config.get<string>('APPLE_BUNDLE_ID', 'com.placeholder.coursefisher'),
        ],
      },
    },
  };
}
