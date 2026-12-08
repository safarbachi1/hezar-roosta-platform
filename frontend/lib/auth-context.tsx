"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, getStoredToken, setStoredToken } from "./api";
import { AbacScope, LoginResult, MeResult, RoleAssignment, User } from "./types";

interface AuthContextValue {
  user: User | null;
  roles: string[];
  scopes: AbacScope | null;
  assignments: RoleAssignment[];
  token: string | null;
  loading: boolean;
  theme: "light" | "dark";
  toggleTheme: () => void;
  refreshMe: () => Promise<boolean>;
  login: (identifier: string, password: string, mfaCode?: string) => Promise<LoginResult>;
  verifyMfa: (challengeToken: string, code: string) => Promise<LoginResult>;
  registerAccount: (payload: {
    name: string;
    username: string;
    phone: string;
    email?: string;
    national_id?: string;
    education?: string;
    province_name?: string;
    county_name?: string;
    village_name?: string;
    password: string;
    verification_token: string;
  }) => Promise<LoginResult>;
  verifySmsOtp: (phone: string, code: string) => Promise<LoginResult>;
  isPublicOnly: () => boolean;
  logout: () => Promise<void>;
  hasRole: (target: string | string[]) => boolean;
  hasPermission: (perm: string) => boolean;
  canViewFinancials: () => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [scopes, setScopes] = useState<AbacScope | null>(null);
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("hr_theme");
    if (savedTheme === "dark") {
      document.documentElement.classList.add("dark");
      queueMicrotask(() => setTheme("dark"));
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      window.localStorage.setItem("hr_theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const refreshMe = useCallback(async (): Promise<boolean> => {
    const stored = getStoredToken();
    if (!stored) {
      setUser(null);
      setRoles([]);
      setScopes(null);
      setAssignments([]);
      setToken(null);
      setLoading(false);
      return false;
    }

    try {
      const res = await apiFetch<MeResult>("/auth/me", { token: stored });
      setToken(stored);
      setUser(res.data.user);
      setRoles(res.data.roles || []);
      setScopes(res.data.scopes || null);
      setAssignments(res.data.assignments || []);
      setLoading(false);
      return true;
    } catch {
      setStoredToken(null);
      setToken(null);
      setUser(null);
      setRoles([]);
      setScopes(null);
      setAssignments([]);
      setLoading(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshMe();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshMe]);

  const login = useCallback(
    async (identifier: string, password: string, mfaCode?: string): Promise<LoginResult> => {
      const res = await apiFetch<LoginResult>("/auth/login", {
        method: "POST",
        body: { login: identifier, password, ...(mfaCode ? { mfa_code: mfaCode } : {}) },
        token: null,
      });

      if (!res.data.mfa_required && res.data.token) {
        setStoredToken(res.data.token);
        setToken(res.data.token);
        setUser(res.data.user);
        setRoles(res.data.roles || []);
        setScopes(res.data.scopes || null);
        await refreshMe();
      }
      return res.data;
    },
    [refreshMe]
  );

  const verifyMfa = useCallback(
    async (challengeToken: string, code: string): Promise<LoginResult> => {
      const res = await apiFetch<LoginResult>("/auth/mfa/verify", {
        method: "POST",
        body: { challenge_token: challengeToken, code },
        token: null,
      });

      if (res.data.token) {
        setStoredToken(res.data.token);
        setToken(res.data.token);
        setUser(res.data.user);
        setRoles(res.data.roles || []);
        setScopes(res.data.scopes || null);
        await refreshMe();
      }
      return res.data;
    },
    [refreshMe]
  );

  const registerAccount = useCallback(
    async (payload: {
      name: string;
      username: string;
      phone: string;
      email?: string;
      national_id?: string;
      education?: string;
      province_name?: string;
      county_name?: string;
      village_name?: string;
      password: string;
      verification_token: string;
    }): Promise<LoginResult> => {
      const res = await apiFetch<LoginResult>("/auth/register", {
        method: "POST",
        body: payload,
        token: null,
      });

      if (res.data.token) {
        setStoredToken(res.data.token);
        setToken(res.data.token);
        setUser(res.data.user);
        setRoles(res.data.roles || []);
        setScopes(res.data.scopes || null);
        await refreshMe();
      }
      return res.data;
    },
    [refreshMe]
  );

  const verifySmsOtp = useCallback(
    async (phone: string, code: string): Promise<LoginResult> => {
      const res = await apiFetch<LoginResult>("/auth/otp/verify", {
        method: "POST",
        body: { phone, code },
        token: null,
      });

      if (res.data.token) {
        setStoredToken(res.data.token);
        setToken(res.data.token);
        setUser(res.data.user);
        setRoles(res.data.roles || []);
        setScopes(res.data.scopes || null);
        await refreshMe();
      }
      return res.data;
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      if (token) {
        await apiFetch("/auth/logout", { method: "POST", token });
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      setStoredToken(null);
      setToken(null);
      setUser(null);
      setRoles([]);
      setScopes(null);
      setAssignments([]);
    }
  }, [token]);

  const hasRole = useCallback(
    (target: string | string[]) => {
      const targets = Array.isArray(target) ? target : [target];
      return targets.some((r) => roles.includes(r));
    },
    [roles]
  );

  const hasPermission = useCallback(
    (perm: string) => {
      if (roles.includes("holding_admin")) return true;
      return Boolean(scopes?.permissions?.includes(perm));
    },
    [roles, scopes]
  );

  const canViewFinancials = useCallback(() => {
    return (
      hasRole(["holding_admin", "holding_exec", "company_ceo", "company_pm", "supervisor", "evaluator"]) ||
      hasPermission("projects.view_financials")
    );
  }, [hasRole, hasPermission]);

  const isPublicOnly = useCallback(
    () => roles.length > 0 && roles.every((r) => r === "public_user"),
    [roles]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        roles,
        scopes,
        assignments,
        token,
        loading,
        theme,
        toggleTheme,
        refreshMe,
        login,
        verifyMfa,
        registerAccount,
        verifySmsOtp,
        isPublicOnly,
        logout,
        hasRole,
        hasPermission,
        canViewFinancials,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
