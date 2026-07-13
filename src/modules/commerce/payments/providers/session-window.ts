export const CHECKOUT_SESSION_TTL_MS = 30 * 60 * 1000;

export function settleUnresolved(createdAt: Date): 'pending' | 'failed' {
  const age = Date.now() - createdAt.getTime();
  return age < CHECKOUT_SESSION_TTL_MS ? 'pending' : 'failed';
}
