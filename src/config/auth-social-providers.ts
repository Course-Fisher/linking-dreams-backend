import { createPrivateKey, sign } from 'node:crypto';

import type { ConfigService } from '@nestjs/config';

export const APPLE_ORIGIN = 'https://appleid.apple.com';

const APPLE_SECRET_TTL_SECONDS = 150 * 24 * 60 * 60;
const APPLE_SECRET_REFRESH_MARGIN_SECONDS = 24 * 60 * 60;

export function isAppleSignInEnabled(config: ConfigService) {
  return Boolean(config.get<string>('APPLE_CLIENT_ID')?.trim());
}

export function buildSocialProviders(config: ConfigService) {
  const clientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
  const mobileClientIds = (config.get<string>('GOOGLE_MOBILE_CLIENT_ID') ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id && id !== clientId);

  return {
    google: {
      clientId:
        mobileClientIds.length > 0 ? [clientId, ...mobileClientIds] : clientId,
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
    },
    ...(isAppleSignInEnabled(config)
      ? { apple: buildAppleProvider(config) }
      : {}),
  };
}

function buildAppleProvider(config: ConfigService) {
  const clientId = config.getOrThrow<string>('APPLE_CLIENT_ID').trim();
  const bundleId = config.get<string>('APPLE_APP_BUNDLE_ID')?.trim();
  const signSecret = appleClientSecretSigner({
    clientId,
    teamId: config.getOrThrow<string>('APPLE_TEAM_ID'),
    keyId: config.getOrThrow<string>('APPLE_KEY_ID'),
    privateKey: config.getOrThrow<string>('APPLE_PRIVATE_KEY'),
  });

  let secret = signSecret();
  return {
    clientId,
    get clientSecret() {
      if (
        secret.expiresAt - APPLE_SECRET_REFRESH_MARGIN_SECONDS <
        nowSeconds()
      ) {
        secret = signSecret();
      }
      return secret.token;
    },
    audience: bundleId ? [clientId, bundleId] : [clientId],
  };
}

function appleClientSecretSigner(opts: {
  clientId: string;
  teamId: string;
  keyId: string;
  privateKey: string;
}) {
  const key = createPrivateKey(opts.privateKey.replace(/\\n/g, '\n'));

  return () => {
    const iat = nowSeconds();
    const exp = iat + APPLE_SECRET_TTL_SECONDS;
    const header = base64url({ alg: 'ES256', kid: opts.keyId });
    const payload = base64url({
      iss: opts.teamId,
      sub: opts.clientId,
      aud: APPLE_ORIGIN,
      iat,
      exp,
    });
    const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
      key,
      dsaEncoding: 'ieee-p1363',
    }).toString('base64url');

    return { token: `${header}.${payload}.${signature}`, expiresAt: exp };
  };
}

function base64url(value: object) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}
