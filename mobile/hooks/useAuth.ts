// hooks/useAuth.ts
// Auth context: JWT storage, login, logout, current user

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { router } from 'expo-router';
import {
  clearToken,
  fetchMe,
  getToken,
  login as apiLogin,
  registerUnauthorizedHandler,
  setToken,
  type LoginResponse,
  type User,
} from '../services/api';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AuthState {
  token:       string | null;
  user:        User | null;
  isLoading:   boolean;
  isLoggedIn:  boolean;
}

interface AuthActions {
  login:  (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Refresh the current user object from the API. */
  refreshUser: () => Promise<void>;
}

export type AuthContextValue = AuthState & AuthActions;

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setTokenState]   = useState<string | null>(null);
  const [user, setUser]          = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Hydrate token and user from SecureStore on mount
  useEffect(() => {
    (async () => {
      try {
        const stored = await getToken();
        if (stored) {
          setTokenState(stored);
          const me = await fetchMe();
          setUser(me);
        }
      } catch {
        // Token invalid or expired — clear it silently
        await clearToken();
        setTokenState(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // Register global 401 handler
  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setTokenState(null);
      setUser(null);
      router.replace('/login');
    });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res: LoginResponse = await apiLogin(email, password);
    await setToken(res.access_token);
    setTokenState(res.access_token);
    setUser(res.user);
    router.replace('/(tabs)/dashboard');
  }, []);

  const logout = useCallback(async () => {
    await clearToken();
    setTokenState(null);
    setUser(null);
    router.replace('/login');
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const me = await fetchMe();
      setUser(me);
    } catch {
      // If refresh fails (401), the global handler will redirect
    }
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      isLoading,
      isLoggedIn: !!token,
      login,
      logout,
      refreshUser,
    }),
    [token, user, isLoading, login, logout, refreshUser],
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
