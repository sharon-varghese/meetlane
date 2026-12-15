"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { ApiError, apiRequest } from "@/services/api-service";
import type { Identity } from "@/types/auth";

interface AuthContextValue {
  identity: Identity | null;
  loading: boolean;
  /** True for a registered account (guests can join meetings but not host them). */
  isUser: boolean;
  login: (email: string, password: string) => Promise<Identity>;
  register: (displayName: string, email: string, password: string) => Promise<Identity>;
  continueAsGuest: (displayName: string) => Promise<Identity>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setIdentity(await apiRequest<Identity>("auth/me"));
    } catch (error) {
      if (!(error instanceof ApiError) || error.status === 401) setIdentity(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const me = await apiRequest<Identity>("auth/me");
        if (active) setIdentity(me);
      } catch {
        if (active) setIdentity(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const session = useCallback(async (path: string, body: unknown) => {
    const result = await apiRequest<{ identity: Identity }>(path, body, "POST");
    setIdentity(result.identity);
    return result.identity;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      identity,
      loading,
      isUser: identity?.kind === "user",
      login: (email, password) => session("/api/auth/login", { email, password }),
      register: (display_name, email, password) =>
        session("/api/auth/register", { display_name, email, password }),
      continueAsGuest: (display_name) => session("/api/auth/guest", { display_name }),
      logout: async () => {
        await apiRequest("/api/auth/logout", {}, "POST").catch(() => undefined);
        setIdentity(null);
      },
      refresh,
    }),
    [identity, loading, refresh, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
