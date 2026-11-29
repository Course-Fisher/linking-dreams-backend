export const EMAIL_BRAND_NAME = process.env.EMAIL_BRAND_NAME ?? 'Coursefisher';

export const EMAIL_SENDER_ADDRESS =
  process.env.EMAIL_SENDER_ADDRESS ?? 'noreply@coursefisher.com';

export const EMAIL_FROM = `${EMAIL_BRAND_NAME} <${EMAIL_SENDER_ADDRESS}>`;

const dashboardUrl = (process.env.DASHBOARD_URL ?? '').replace(/\/+$/, '');

export const EMAIL_LOGO_URL =
  process.env.EMAIL_LOGO_URL ??
  (dashboardUrl ? `${dashboardUrl}/logo192.png` : null);
