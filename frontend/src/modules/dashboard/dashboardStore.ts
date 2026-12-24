import { create } from "zustand";
import {
  fetchDashboardFilesList,
  type DashboardListItem,
} from "../../components/modules/fileApi";
import { useAuthStore } from "../../stores/authStore";

const PAGE_SIZE = 25;

let initialInFlight: Promise<void> | null = null;
let moreInFlight: Promise<void> | null = null;

interface DashboardFilesState {
  items: DashboardListItem[];
  loaded: boolean;
  loadedUserId: string | null;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  nextCursor: string | null;
  error: string | null;
  fetchInitial: (force?: boolean) => Promise<void>;
  fetchMore: () => Promise<void>;
  invalidate: () => void;
}

export const useDashboardFilesStore = create<DashboardFilesState>((set, get) => ({
  items: [],
  loaded: false,
  loadedUserId: null,
  loading: false,
  loadingMore: false,
  hasMore: false,
  nextCursor: null,
  error: null,

  invalidate: () => {
    set({
      loaded: false,
      loadedUserId: null,
      nextCursor: null,
      hasMore: false,
      error: null,
    });
  },

  fetchInitial: async (force = false) => {
    const { authenticated, userId } = useAuthStore.getState();
    const state = get();

    if (!authenticated || !userId) {
      set({
        items: [],
        loaded: true,
        loadedUserId: null,
        loading: false,
        loadingMore: false,
        hasMore: false,
        nextCursor: null,
        error: null,
      });
      return;
    }

    if (state.loaded && state.loadedUserId === userId && !force) return;
    if (initialInFlight && !force) return initialInFlight;

    initialInFlight = (async () => {
      set({ loading: true, error: null });
      try {
        const page = await fetchDashboardFilesList(null, PAGE_SIZE);
        set({
          items: page.files,
          loaded: true,
          loadedUserId: userId,
          loading: false,
          hasMore: page.has_more,
          nextCursor: page.next_cursor,
          error: null,
        });
      } catch (err) {
        if (err instanceof Error && err.message === "UNAUTHORIZED") {
          useAuthStore.getState().clearSession();
          set({
            items: [],
            loaded: true,
            loadedUserId: null,
            loading: false,
            hasMore: false,
            nextCursor: null,
            error: null,
          });
        } else {
          set({
            items: [],
            loaded: true,
            loadedUserId: userId,
            loading: false,
            hasMore: false,
            nextCursor: null,
            error: "Failed to load files from server",
          });
        }
      } finally {
        initialInFlight = null;
      }
    })();

    return initialInFlight;
  },

  fetchMore: async () => {
    const state = get();
    if (!state.hasMore || !state.nextCursor || state.loadingMore || moreInFlight) return;
    if (!useAuthStore.getState().authenticated) return;

    const cursor = state.nextCursor;
    moreInFlight = (async () => {
      set({ loadingMore: true });
      try {
        const page = await fetchDashboardFilesList(cursor, PAGE_SIZE);
        set((prev) => {
          const seen = new Set(prev.items.map((it) => it.id));
          const incoming = page.files.filter((it) => !seen.has(it.id));
          return {
            items: incoming.length > 0 ? [...prev.items, ...incoming] : prev.items,
            hasMore: page.has_more,
            nextCursor: page.next_cursor,
            loadingMore: false,
          };
        });
      } catch (err) {
        if (err instanceof Error && err.message === "UNAUTHORIZED") {
          useAuthStore.getState().clearSession();
          set({
            items: [],
            loaded: true,
            loadedUserId: null,
            hasMore: false,
            nextCursor: null,
            loadingMore: false,
          });
        } else {
          set({ loadingMore: false });
        }
      } finally {
        moreInFlight = null;
      }
    })();

    return moreInFlight;
  },
}));
