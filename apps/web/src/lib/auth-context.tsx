'use client';

import * as React from 'react';
import type {
  AuthUserDto,
  LoginRequestDto,
  LoginResponseDto,
  LogoutResponseDto,
  UserRole,
} from '@campusjob/contracts';
import { apiClient, ApiClientError, refreshSession, setAccessToken } from '@/lib/api-client';
import { invalidateCvPdfCache } from '@/lib/pdf-preview';

interface AuthContextValue {
  user: AuthUserDto | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginRequestDto) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
  refresh: () => Promise<AuthUserDto | null>;
}

// Keep only a per-tab flag across reloads. Never persist credentials.
const sessionKey = 'campusjob:authenticated';
function rememberSession(active: boolean) {
  try {
    if (active) window.sessionStorage.setItem(sessionKey, '1');
    else window.sessionStorage.removeItem(sessionKey);
  } catch { /* Storage may be blocked. */ }
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    // A preview belongs to the signed-in account, including in-flight downloads.
    return () => invalidateCvPdfCache();
  }, [user?.id]);

  const signedIn = React.useRef(false);
  const refresh = React.useCallback(async () => {
    try {
      const response = await refreshSession();
      signedIn.current = true;
      rememberSession(true);
      setUser(response.user);
      return response.user;
    } catch {
      // Only an explicit refresh 401 ends the session (handled by onExpired).
      return null;
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;

    let redirecting = false;
    const onExpired = () => {
      if (redirecting) return;
      let expired = signedIn.current;
      try { expired ||= window.sessionStorage.getItem(sessionKey) === '1'; } catch { /* In-memory only */ }
      signedIn.current = false;
      rememberSession(false);
      setUser(null);
      if (/^\/(candidate|employer|admin|moderator|notifications)(\/|$)/.test(window.location.pathname)) {
        redirecting = true;
        window.location.replace(expired ? '/login?expired=1' : '/login');
      }
    };
    window.addEventListener('auth:expired', onExpired);
    void refresh().finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    return () => {
      cancelled = true;
      window.removeEventListener('auth:expired', onExpired);
    };
  }, [refresh]);

  const login = React.useCallback(async (credentials: LoginRequestDto) => {
    const response = await apiClient<LoginResponseDto>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });

    setAccessToken(response.accessToken);
    signedIn.current = true;
    rememberSession(true);
    setUser(response.user);
    return response.user;
  }, []);

  const logout = React.useCallback(async () => {
    signedIn.current = false;
    rememberSession(false);
    try {
      await apiClient<LogoutResponseDto>('/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      logout,
      refresh,
    }),
    [user, isLoading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}

export function getAuthErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiClientError) {
    if (error.status === 401) return 'Email hoặc mật khẩu không chính xác.';
    if (error.status === 403) return error.message || 'Tài khoản chưa được phép đăng nhập.';
    if (error.status === 429) return 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.';
    return error.message || fallback;
  }

  return fallback;
}

export function getDashboardPath(role: UserRole) {
  switch (role) {
    case 'STUDENT':
      return '/candidate';
    case 'EMPLOYER':
      return '/employer';
    case 'MODERATOR':
      return '/moderator/moderation';
    case 'ADMIN':
      return '/admin';
    default:
      return '/';
  }
}
