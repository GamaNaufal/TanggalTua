"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Profile } from "@/lib/domain/types";
import { isMockBackendEnabled } from "@/lib/config/env";
import {
  repositories,
  type SignInInput,
  type SignUpInput,
} from "@/lib/repositories";

export interface DemoAccountPreset {
  id: "user" | "admin";
  label: string;
  roleLabel: string;
  email: string;
  password: string;
}

export const MOCK_DEMO_ACCOUNTS: readonly DemoAccountPreset[] = [
  {
    id: "user",
    label: "Akun Mahasiswa",
    roleLabel: "Mahasiswa Kontributor",
    email: "mahasiswa@example.com",
    password: "password123",
  },
  {
    id: "admin",
    label: "Akun Admin",
    roleLabel: "Admin Moderator",
    email: "admin@tanggaltua.id",
    password: "password123",
  },
] as const;

export interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  error: string | null;
  isMockMode: boolean;
  signIn: (input: SignInInput) => Promise<Profile>;
  signUp: (input: SignUpInput) => Promise<Profile>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<Profile | null>;
  resetMockDatabase: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const isMockMode = isMockBackendEnabled();
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSession = useCallback(async (): Promise<Profile | null> => {
    try {
      const session = await repositories.auth.getSession();
      setUser(session);
      setError(null);
      return session;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal memuat sesi pengguna.";
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let subscribeFailed = false;

    async function syncFromRepository() {
      try {
        const session = await repositories.auth.getSession();
        if (active) {
          setUser(session);
          if (!subscribeFailed) {
            setError(null);
          }
        }
      } catch (err) {
        if (active && !subscribeFailed) {
          setError(
            err instanceof Error ? err.message : "Gagal memuat sesi pengguna."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void syncFromRepository();

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = repositories.auth.subscribe(() => {
        void syncFromRepository();
      });
    } catch (err) {
      subscribeFailed = true;
      const message =
        err instanceof Error ? err.message : "Gagal memantau sesi pengguna.";
      queueMicrotask(() => {
        if (active) {
          setError(message);
          setLoading(false);
        }
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const signIn = useCallback(async (input: SignInInput): Promise<Profile> => {
    const profile = await repositories.auth.signIn(input);
    setUser(profile);
    setError(null);
    setLoading(false);
    return profile;
  }, []);

  const signUp = useCallback(async (input: SignUpInput): Promise<Profile> => {
    const profile = await repositories.auth.signUp(input);
    setUser(profile);
    setError(null);
    setLoading(false);
    return profile;
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    await repositories.auth.signOut();
    setUser(null);
    setError(null);
    setLoading(false);
  }, []);

  const resetMockDatabase = useCallback(async (): Promise<void> => {
    if (!isMockBackendEnabled()) {
      throw new Error(
        "Reset data simulasi hanya tersedia saat mode mock lokal aktif."
      );
    }
    await repositories.resetMockDatabase();
    setUser(null);
    setError(null);
    setLoading(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        isMockMode,
        signIn,
        signUp,
        signOut,
        refreshSession,
        resetMockDatabase,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }
  return ctx;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
