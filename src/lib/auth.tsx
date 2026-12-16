"use client";

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { actingContext, api, ApiError, decodeJwt, tokenStore } from "./api";
import type { Account, AssistantOf, DoctorProfile, PatientProfile, Role, TokenPair, ViewRole } from "./types";

/**
 * The signed-in account and the view the app is in. One account can be a patient and a doctor
 * (and a doctor's assistant): `role` is the side the app currently shows — "patient" or
 * "doctor" (also "doctor" while working as an assistant, with `assistantFor` set) — and
 * `roles` what the account holds.
 */
export interface Session {
  userId: number;
  role: Role;
  view: ViewRole;
  roles: Role[];
  assistantFor: AssistantOf | null;
}

interface AuthContextValue {
  /** "loading" until the browser has read the stored session (always so during prerender). */
  status: "loading" | "anonymous" | "authenticated";
  session: Session | null;
  account: Account | null;
  /** The profile's full_name; null until loaded or if not filled in yet. */
  displayName: string | null;
  profileLoaded: boolean;
  /** Signed in, but the emailed code hasn't been entered: the API refuses everything but
   * confirming the account (see /verify). False until the account has been read. */
  needsVerification: boolean;
  /** Sign in with an email address or a mobile number. */
  login(identifier: string, password: string): Promise<Session>;
  register(contact: { email?: string; phone?: string }, password: string, role: Role, pmdcNumber?: string, fullName?: string): Promise<Session>;
  logout(): Promise<void>;
  /** Ends every session of this account (every device, this one included). */
  logoutAll(): Promise<void>;
  /** Re-read the profile after it was edited (keeps the navbar name current). */
  reloadProfile(): void;
  /** Re-read the account (roles, assistant work) after it changed. */
  reloadAccount(): Promise<Account | null>;
  /** Switch between the Patient and Doctor views, or work as an assistant for a doctor. */
  setView(view: ViewRole, doctorId?: number): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const VIEW_KEY = (userId: number) => `mc_view_${userId}`;

function readView(userId: number): string | null {
  try {
    return window.localStorage.getItem(VIEW_KEY(userId));
  } catch {
    return null;
  }
}

function writeView(userId: number, value: string | null) {
  try {
    if (value) window.localStorage.setItem(VIEW_KEY(userId), value);
    else window.localStorage.removeItem(VIEW_KEY(userId));
  } catch {
    // storage unavailable: the view just isn't remembered
  }
}

function claimsOf(token: string | null): { userId: number; role: Role } | null {
  const claims = token ? decodeJwt(token) : null;
  if (!claims?.role || (claims.role !== "doctor" && claims.role !== "patient")) return null;
  return { userId: Number(claims.sub), role: claims.role };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined = not read yet (server prerender and hydration).
  const [access, setAccess] = useState<string | null | undefined>(undefined);
  const [account, setAccount] = useState<Account | null>(null);
  const [viewValue, setViewValue] = useState<string | null>(null);

  useEffect(() => {
    // The stored session is adopted in a transition, not via useSyncExternalStore: that hook
    // applies the post-hydration change as an urgent update, which reaches the navbar's
    // Suspense boundary before it has hydrated and makes React discard its server HTML
    // (React error #418). A transition lets React finish hydrating the boundary first.
    // Login/logout below still update immediately — they set state from the event itself.
    const adopt = () => startTransition(() => setAccess(tokenStore.getAccess()));
    adopt();
    return tokenStore.subscribe(adopt); // token refresh, expiry, other tabs
  }, []);

  const claims = useMemo(() => (access === undefined ? null : claimsOf(access)), [access]);
  const userId = claims?.userId ?? null;

  // The account (roles, assistant work), read once per signed-in user.
  const loadAccount = useCallback(async (): Promise<Account | null> => {
    try {
      const me = await api<Account>("/auth/me");
      setAccount(me);
      return me;
    } catch {
      return null;
    }
  }, []);
  useEffect(() => {
    if (userId === null) return;
    startTransition(() => setViewValue(readView(userId)));
    let cancelled = false;
    api<Account>("/auth/me")
      .then((me) => !cancelled && setAccount(me))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const session = useMemo<Session | null>(() => {
    if (!claims) return null;
    const mine = account && account.id === claims.userId ? account : null;
    const roles: Role[] = mine ? mine.roles.filter((r): r is Role => r === "patient" || r === "doctor") : [claims.role];
    let view: ViewRole = claims.role;
    let assistantFor: AssistantOf | null = null;
    if (viewValue?.startsWith("assistant:")) {
      const doctorId = Number(viewValue.split(":")[1]);
      assistantFor = mine?.assistant_of.find((a) => a.doctor_id === doctorId) ?? null;
      if (assistantFor) view = "assistant";
      else if (!mine) view = "assistant"; // not loaded yet: keep the remembered view until it is
    } else if (viewValue === "patient" || viewValue === "doctor") {
      view = roles.includes(viewValue) ? viewValue : roles[0] ?? claims.role;
    }
    if (view === "assistant" && !assistantFor && mine) view = roles[0] ?? claims.role;
    const role: Role = view === "assistant" ? "doctor" : view;
    return { userId: claims.userId, role, view, roles, assistantFor };
  }, [claims, account, viewValue]);

  // Every request says which side it acts on.
  useEffect(() => {
    actingContext.role = session && session.roles.length > 1 && session.view !== "assistant" ? session.role : null;
    actingContext.doctorId = session?.view === "assistant" ? (session.assistantFor?.doctor_id ?? null) : null;
  }, [session]);

  const needsVerification = Boolean(session && account?.id === session.userId && account.needs_verification);

  const status = access === undefined ? "loading" : session ? "authenticated" : "anonymous";

  const [profile, setProfile] = useState<{ key: string; name: string | null } | null>(null);
  const [profileVersion, setProfileVersion] = useState(0);
  const profileKey = session ? `${session.view}-${session.userId}-${profileVersion}` : null;

  useEffect(() => {
    if (!session || !profileKey || needsVerification) return;
    let cancelled = false;
    const path = session.view === "doctor" ? "/doctors/me" : "/patients/me";
    api<DoctorProfile | PatientProfile>(path)
      .then((p) => !cancelled && setProfile({ key: profileKey, name: p.full_name }))
      .catch(() => !cancelled && setProfile({ key: profileKey, name: null }));
    return () => {
      cancelled = true;
    };
  }, [session, profileKey, needsVerification]);

  const current = profile && profile.key === profileKey ? profile : null;

  const login = useCallback(async (identifier: string, password: string) => {
    const pair = await api<TokenPair>("/auth/login", { method: "POST", body: { identifier, password }, auth: false });
    tokenStore.set(pair.access_token, pair.refresh_token);
    setAccess(pair.access_token);
    const c = claimsOf(pair.access_token);
    if (!c) throw new Error("Unexpected login response.");
    const view = readView(c.userId);
    const me = await api<Account>("/auth/me").catch(() => null);
    if (me) setAccount(me);
    const roles = (me?.roles ?? [c.role]).filter((r): r is Role => r === "patient" || r === "doctor");
    const role: Role = view === "patient" || view === "doctor" ? (roles.includes(view) ? view : c.role) : c.role;
    return { userId: c.userId, role, view: role, roles, assistantFor: null };
  }, []);

  const register = useCallback(
    async (contact: { email?: string; phone?: string }, password: string, role: Role, pmdcNumber?: string, fullName?: string) => {
      // pmdc_number is required for doctors and refused for patients, so only send it for doctors.
      const body = {
        ...contact, password, role,
        ...(role === "doctor" && pmdcNumber ? { pmdc_number: pmdcNumber } : {}),
        ...(fullName ? { full_name: fullName } : {}),
      };
      await api("/auth/register", { method: "POST", body, auth: false });
      return login(contact.email || contact.phone || "", password);
    },
    [login],
  );

  const logout = useCallback(async () => {
    const refreshToken = tokenStore.getRefresh();
    tokenStore.clear();
    setAccess(null);
    setAccount(null);
    actingContext.role = actingContext.doctorId = null;
    if (refreshToken) {
      // Revoke server-side too; the local session is already gone either way.
      await api("/auth/logout", { method: "POST", body: { refresh_token: refreshToken }, auth: false }).catch(() => {});
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await api("/auth/logout-all", { method: "POST" });
    } catch (e) {
      // 401: this session had already been ended (e.g. from another device) — same outcome.
      if (!(e instanceof ApiError && e.status === 401)) throw e;
    }
    tokenStore.clear();
    setAccess(null);
    setAccount(null);
  }, []);

  const reloadProfile = useCallback(() => setProfileVersion((v) => v + 1), []);

  const setView = useCallback(
    (view: ViewRole, doctorId?: number) => {
      if (userId === null) return;
      const value = view === "assistant" ? `assistant:${doctorId}` : view;
      writeView(userId, value);
      // Applied at once so the next request carries the new side.
      actingContext.role = view === "assistant" ? null : view;
      actingContext.doctorId = view === "assistant" ? (doctorId ?? null) : null;
      setViewValue(value);
    },
    [userId],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      account,
      displayName: current?.name ?? null,
      profileLoaded: current !== null,
      needsVerification,
      login,
      register,
      logout,
      logoutAll,
      reloadProfile,
      reloadAccount: loadAccount,
      setView,
    }),
    [status, session, account, current, needsVerification, login, register, logout, logoutAll, reloadProfile, loadAccount, setView],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

export function dashboardPath(role: Role | ViewRole): string {
  return role === "doctor" || role === "assistant" ? "/doctor" : "/patient";
}
