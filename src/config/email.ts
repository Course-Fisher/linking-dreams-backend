export const EMAIL_BRAND_NAME = process.env.EMAIL_BRAND_NAME ?? 'Coursefisher';

export const EMAIL_SENDER_ADDRESS =
  process.env.EMAIL_SENDER_ADDRESS ?? 'noreply@coursefisher.com';

export const EMAIL_FROM = `${EMAIL_BRAND_NAME} <${EMAIL_SENDER_ADDRESS}>`;
