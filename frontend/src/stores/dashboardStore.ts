import { create } from "zustand";
import { fetchPrivateFiles, fetchLocalDashboard, FileRecord } from "../services/privateApi";
import { useAuthStore } from "./authStore";

const BENTO = [1, 3, 2, 3, 1, 2, 3, 3, 2, 3, 1, 3];

function arrangeBento(files: FileRecord[]): FileRecord[] {
  const ms = files.filter((f) => f.type === "model");
  const gs = files.filter((f) => f.type === "gameplay");
  const ps = files.filter((f) => f.type === "playback");
  const res: FileRecord[] = [];
  let pat = 0;
  while (ms.length > 0 || gs.length > 0 || ps.length > 0) {
    const t = BENTO[pat % BENTO.length];
    let picked: FileRecord | undefined;
    if (t === 1 && ms.length) picked = ms.shift();
    else if (t === 2 && gs.length) picked = gs.shift();
    else if (t === 3 && ps.length) picked = ps.shift();
    else picked = ms.shift() || gs.shift() || ps.shift();
    if (picked) res.push(picked);
    pat++;
  }
  return res;
}

let localInFlight: Promise<void> | null = null;
let privateInFlight: Promise<void> | null = null;
let moreInFlight: Promise<void> | null = null;

interface DashboardState {
  privateItems: FileRecord[];
  localItems: FileRecord[];
  privateLoaded: boolean;
  localLoaded: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  nextCursor: string | null;
  error: string | null;
  fetchFiles: (force?: boolean) => Promise<void>;
  fetchMoreFiles: () => Promise<void>;
  fetchDashboard: (isLocal?: boolean, force?: boolean) => Promise<void>;
  invalidate: () => void;
  updateItemDisplayName: (id: string, displayName: string, isLocal?: boolean) => void;
  removeItem: (id: string, isLocal?: boolean) => void;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  privateItems: [],
  localItems: [],
  privateLoaded: false,
  localLoaded: false,
  loadingMore: false,
  hasMore: false,
  nextCursor: null,
  error: null,

  invalidate: () =>
    set({
      privateLoaded: false,
      localLoaded: false,
      nextCursor: null,
      hasMore: false,
      error: null,
    }),

  updateItemDisplayName: (id, displayName, isLocal = false) => {
    const key = isLocal ? "localItems" : "privateItems";
    set((state) => ({
      [key]: state[key].map((it) => (it.id === id ? { ...it, display_name: displayName } : it)),
    }));
  },

  removeItem: (id, isLocal = false) => {
    const key = isLocal ? "localItems" : "privateItems";
    set((state) => ({
      [key]: state[key].filter((it) => it.id !== id),
    }));
  },

  fetchFiles: async (force = false) => {
    const s = get();
    if (s.privateLoaded && !force) return;

    const { authenticated } = useAuthStore.getState();
    if (!authenticated) {
      set({
        privateItems: [],
        privateLoaded: true,
        nextCursor: null,
        hasMore: false,
        error: null,
      });
      return;
    }

    if (privateInFlight && !force) return privateInFlight;
    privateInFlight = (async () => {
      try {
        const page = await fetchPrivateFiles(null, 16);
        set({
          privateItems: arrangeBento(page.files || []),
          nextCursor: page.next_cursor || null,
          hasMore: Boolean(page.has_more),
          privateLoaded: true,
          error: null,
        });
      } catch (err: any) {
        if (err?.message === "UNAUTHORIZED") {
          useAuthStore.getState().clearSession();
          set({ privateItems: [], nextCursor: null, hasMore: false, privateLoaded: true, error: null });
        } else {
          set({
            privateItems: [],
            nextCursor: null,
            hasMore: false,
            privateLoaded: true,
            error: "Failed to load files from server",
          });
        }
      } finally {
        privateInFlight = null;
      }
    })();
    return privateInFlight;
  },

  fetchMoreFiles: async () => {
    const s = get();
    if (!s.hasMore || !s.nextCursor || s.loadingMore || moreInFlight) return;
    if (!useAuthStore.getState().authenticated) return;

    moreInFlight = (async () => {
      set({ loadingMore: true });
      try {
        const page = await fetchPrivateFiles(get().nextCursor, 16);
        set((state) => {
          const existing = new Set(state.privateItems.map((it) => it.id));
          const incoming = arrangeBento((page.files || []).filter((it) => !existing.has(it.id)));
          return {
            privateItems: [...state.privateItems, ...incoming],
            nextCursor: page.next_cursor || null,
            hasMore: Boolean(page.has_more),
            loadingMore: false,
          };
        });
      } catch {
        set({ loadingMore: false });
      } finally {
        moreInFlight = null;
      }
    })();
    return moreInFlight;
  },

  fetchDashboard: async (isLocal = false, force = false) => {
    if (!isLocal) {
      return get().fetchFiles(force);
    }
    const s = get();
    if (s.localLoaded && !force) return;
    if (localInFlight && !force) return localInFlight;

    localInFlight = (async () => {
      try {
        const page = await fetchLocalDashboard();
        set({ localItems: arrangeBento(page.files || []), localLoaded: true });
      } catch {
        set({ localItems: [], localLoaded: true });
      } finally {
        localInFlight = null;
      }
    })();
    return localInFlight;
  },
}));
