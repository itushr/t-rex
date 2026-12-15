import { create } from "zustand";
import { apiUrl } from "../config/api";

const TOKEN_STORAGE_KEY = "trex_auth_token";

function readStoredToken(): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

interface AuthState {
  userId: string | null;
  userType: "guest" | "perma" | null;
  token: string | null;
  authenticated: boolean;
  authChecked: boolean;
  authStatus: number | null;
  setSession: (userId: string, userType?: "guest" | "perma", token?: string | null) => void;
  clearSession: () => void;
  checkMe: () => Promise<boolean>;
  createGuestSession: () => Promise<string>;
}

let mePromise: Promise<boolean> | null = null;
let guestPromise: Promise<string> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  userId: null,
  userType: null,
  token: readStoredToken(),
  authenticated: false,
  authChecked: false,
  authStatus: null,

  setSession: (userId, userType = "guest", token) => {
    const nextToken = token === undefined ? get().token : token;
    if (token !== undefined) writeStoredToken(token);
    set({ userId, userType, token: nextToken, authenticated: true, authChecked: true, authStatus: 200 });
  },

  clearSession: () => {
    writeStoredToken(null);
    set({ userId: null, userType: null, token: null, authenticated: false, authChecked: true });
  },

  checkMe: async () => {
    if (mePromise) return mePromise;
    mePromise = (async () => {
      try {
        const token = get().token ?? readStoredToken();
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(apiUrl("/api/auth/me"), {
          credentials: "include",
          headers,
        });
        if (res.ok) {
          const data = await res.json();
          const resolvedId = data.user_id ?? data.id ?? null;
          const nextToken: string | null = typeof data.token === "string" ? data.token : token;
          writeStoredToken(nextToken);
          set({
            userId: resolvedId,
            userType: data.type || "guest",
            token: nextToken,
            authenticated: Boolean(resolvedId),
            authChecked: true,
            authStatus: 200,
          });
          return Boolean(resolvedId);
        }
        if (res.status === 401) {
          writeStoredToken(null);
        }
        set({
          userId: null,
          userType: null,
          token: res.status === 401 ? null : get().token,
          authenticated: false,
          authChecked: true,
          authStatus: res.status,
        });
        return false;
      } catch {
        set({
          userId: null,
          userType: null,
          authenticated: false,
          authChecked: true,
          authStatus: 500,
        });
        return false;
      } finally {
        mePromise = null;
      }
    })();
    return mePromise;
  },

  createGuestSession: async () => {
    if (guestPromise) return guestPromise;
    guestPromise = (async () => {
      try {
        const res = await fetch(apiUrl("/api/auth/guest"), {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Failed to initialize guest session");
        const data = await res.json();
        const resolvedId = (data.user_id ?? data.id) as string;
        const nextToken: string | null = typeof data.token === "string" ? data.token : null;
        writeStoredToken(nextToken);
        set({
          userId: resolvedId,
          userType: data.type || "guest",
          token: nextToken,
          authenticated: true,
          authChecked: true,
          authStatus: 200,
        });
        return resolvedId;
      } finally {
        guestPromise = null;
      }
    })();
    return guestPromise;
  },
}));
