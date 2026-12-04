import { create } from "zustand";

interface AuthState {
  userId: string | null;
  userType: "guest" | "perma" | null;
  authenticated: boolean;
  authChecked: boolean;
  authStatus: number | null;
  setSession: (userId: string, userType?: "guest" | "perma") => void;
  clearSession: () => void;
  checkMe: () => Promise<boolean>;
  createGuestSession: () => Promise<string>;
}

let mePromise: Promise<boolean> | null = null;
let guestPromise: Promise<string> | null = null;

export const useAuthStore = create<AuthState>((set) => ({
  userId: null,
  userType: null,
  authenticated: false,
  authChecked: false,
  authStatus: null,

  setSession: (userId, userType = "guest") => {
    set({ userId, userType, authenticated: true, authChecked: true, authStatus: 200 });
  },

  clearSession: () => {
    set({ userId: null, userType: null, authenticated: false, authChecked: true });
  },

  checkMe: async () => {
    if (mePromise) return mePromise;
    mePromise = (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          set({
            userId: data.user_id,
            userType: data.type || "guest",
            authenticated: true,
            authChecked: true,
            authStatus: 200,
          });
          return true;
        }
        set({
          userId: null,
          userType: null,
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
        const res = await fetch("/api/auth/guest", {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Failed to initialize guest session");
        const data = await res.json();
        set({
          userId: data.user_id,
          userType: data.type || "guest",
          authenticated: true,
          authChecked: true,
          authStatus: 200,
        });
        return data.user_id as string;
      } finally {
        guestPromise = null;
      }
    })();
    return guestPromise;
  },
}));
