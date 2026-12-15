const rawServerUrl = (import.meta.env.VITE_SERVER_URL ?? "").trim();

export const SERVER_URL = rawServerUrl.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  if (!path) return SERVER_URL;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return SERVER_URL ? `${SERVER_URL}${normalized}` : normalized;
}
