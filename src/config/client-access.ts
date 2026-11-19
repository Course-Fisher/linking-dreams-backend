export const CLIENT_TYPE_HEADER = 'x-client-type';

export type ClientType = 'dashboard' | 'mobile';
export type AccountKind = 'staff' | 'instructor' | 'student';

export const CLIENT_ACCESS_ERROR = {
  studentOnDashboard: 'STUDENT_ACCOUNT_USE_APP',
  workspaceOnMobile: 'WORKSPACE_ACCOUNT_USE_DASHBOARD',
  clientTypeRequired: 'CLIENT_TYPE_REQUIRED',
  emailRegisteredAsStudent: 'EMAIL_REGISTERED_AS_STUDENT',
  emailRegisteredAsInstructor: 'EMAIL_REGISTERED_AS_INSTRUCTOR',
  emailRegistered: 'EMAIL_ALREADY_REGISTERED',
} as const;

export interface ClientAccessDenial {
  code: string;
  message: string;
}

export function parseClientType(
  value: string | null | undefined,
): ClientType | null {
  const normalised = value?.trim().toLowerCase();
  return normalised === 'dashboard' || normalised === 'mobile'
    ? normalised
    : null;
}

export function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export interface ClientSignals {
  headers?: Headers | null;
  method?: string | null;
  dashboardOrigins: string[];
}

// Native app requests carry no Origin; GET navigations (OAuth, email links) stay unclassified.
export function resolveClientType(signals: ClientSignals): ClientType | null {
  const explicit = parseClientType(signals.headers?.get(CLIENT_TYPE_HEADER));
  if (explicit) return explicit;

  const origin = signals.headers?.get('origin');
  if (origin) {
    return signals.dashboardOrigins.includes(origin) ? 'dashboard' : null;
  }
  if (signals.headers?.has('expo-origin')) return 'mobile';

  const method = signals.method?.toUpperCase();
  if (!method || method === 'GET' || method === 'HEAD') return null;
  return 'mobile';
}

export function classifyAccount(input: {
  role?: string | null;
  accountType?: string | null;
  isPlatformMember: boolean;
  hasInstructorProfile: boolean;
}): AccountKind {
  if (input.isPlatformMember || input.role === 'admin') return 'staff';
  if (
    input.role === 'instructor' ||
    input.accountType === 'instructor' ||
    input.hasInstructorProfile
  ) {
    return 'instructor';
  }
  return 'student';
}

export function clientAccessDenial(
  client: ClientType | null,
  kind: AccountKind,
  options: { requireClientType: boolean },
): ClientAccessDenial | null {
  if (!client) {
    return options.requireClientType
      ? {
          code: CLIENT_ACCESS_ERROR.clientTypeRequired,
          message: 'Unsupported client. Please update the app and try again.',
        }
      : null;
  }
  if (client === 'dashboard' && kind === 'student') {
    return {
      code: CLIENT_ACCESS_ERROR.studentOnDashboard,
      message:
        'This is a student account. Please sign in from the Coursefisher app.',
    };
  }
  if (client === 'mobile' && kind !== 'student') {
    return {
      code: CLIENT_ACCESS_ERROR.workspaceOnMobile,
      message:
        'This account is not a student account. Please sign in from the Coursefisher dashboard.',
    };
  }
  return null;
}

export function signupAccountType(client: ClientType | null): string {
  return client === 'dashboard' ? 'instructor' : 'student';
}

export function emailCollisionDenial(kind: AccountKind): ClientAccessDenial {
  if (kind === 'student') {
    return {
      code: CLIENT_ACCESS_ERROR.emailRegisteredAsStudent,
      message:
        'This email is already registered as a student account. Please use a different email to create an instructor account.',
    };
  }
  if (kind === 'instructor') {
    return {
      code: CLIENT_ACCESS_ERROR.emailRegisteredAsInstructor,
      message:
        'This email already has an instructor account. Please sign in instead.',
    };
  }
  return {
    code: CLIENT_ACCESS_ERROR.emailRegistered,
    message: 'This email is already registered. Please sign in instead.',
  };
}
