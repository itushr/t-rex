const rawServerUrl = (import.meta.env.VITE_SERVER_URL ?? "").trim();

export const SERVER_URL = rawServerUrl.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  if (!path) return SERVER_URL;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return SERVER_URL ? `${SERVER_URL}${normalized}` : normalized;
}

export function wsUrl(path = "/api/ws", token?: string | null): string {
  let base: string;
  if (/^wss?:\/\//i.test(path)) {
    base = path;
  } else if (/^https?:\/\//i.test(path)) {
    base = path.replace(/^http/i, "ws");
  } else {
    const normalized = path.startsWith("/") ? path : `/${path}`;
    if (SERVER_URL) {
      base = `${SERVER_URL.replace(/^http/i, "ws")}${normalized}`;
    } else if (typeof window !== "undefined") {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      base = `${proto}//${window.location.host}${normalized}`;
    } else {
      base = `ws://localhost:3002${normalized}`;
    }
  }

  if (!token) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}token=${encodeURIComponent(token)}`;
}
