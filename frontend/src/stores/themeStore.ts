import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";

const STORAGE_KEY = "t-rex-theme";

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    // ignore storage errors
  }
  return "system";
}

function applyThemeToDom(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  const resolvedDark =
    mode === "dark" || (mode === "system" && getSystemPrefersDark());
  const root = document.documentElement;
  root.classList.toggle("dark", resolvedDark);
  root.setAttribute("data-theme", resolvedDark ? "dark" : "light");
}

interface ThemeState {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: readStoredTheme(),
  setTheme: (next) => {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // ignore storage errors
    }
    applyThemeToDom(next);
    set({ theme: next });
  },
}));

let initialized = false;

export function initTheme(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  applyThemeToDom(useThemeStore.getState().theme);

  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  mq?.addEventListener("change", () => {
    if (useThemeStore.getState().theme === "system") {
      applyThemeToDom("system");
    }
  });
}
