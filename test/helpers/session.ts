import type { UserSession } from '@thallesp/nestjs-better-auth';

interface SessionOptions {
  id: string;
  role?: string;
  organizationKind?: string | null;
  organizationId?: string | null;
}

export function buildSession(options: SessionOptions): UserSession {
  return {
    user: {
      id: options.id,
      name: `Test ${options.id}`,
      email: `${options.id}@example.com`,
      role: options.role ?? 'user',
    },
    session: {
      id: `session-${options.id}`,
      userId: options.id,
      activeOrganizationId: options.organizationId ?? null,
      activeOrganizationKind: options.organizationKind ?? null,
    },
  } as unknown as UserSession;
}

export function adminSession(id = 'admin-1') {
  return buildSession({
    id,
    role: 'admin',
    organizationKind: 'platform',
    organizationId: 'org-platform',
  });
}

export function instructorSession(id: string) {
  return buildSession({ id, role: 'instructor' });
}

export function studentSession(id: string) {
  return buildSession({ id });
}
