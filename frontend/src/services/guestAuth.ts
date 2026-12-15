import { apiUrl } from "../config/api";
import { useAuthStore } from "../stores/authStore";

export function getGuestUserId(): string | null {
  return useAuthStore.getState().userId;
}

export function clearGuestSession(): void {
  useAuthStore.getState().clearSession();
}

export async function createNewGuestSession(): Promise<string> {
  return useAuthStore.getState().createGuestSession();
}

export async function ensureGuestSession(): Promise<string> {
  const state = useAuthStore.getState();
  if (state.authenticated && state.userId) return state.userId;
  if (!state.authChecked) {
    const ok = await state.checkMe();
    if (ok) return useAuthStore.getState().userId!;
  }
  return state.createGuestSession();
}

export function buildAuthHeaders(existing?: HeadersInit): Headers {
  const headers = new Headers(existing);
  const token = useAuthStore.getState().token;
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

export async function authFetch(url: string, init?: RequestInit): Promise<Response> {
  await ensureGuestSession();
  const targetUrl = apiUrl(url);
  let res = await fetch(targetUrl, {
    ...init,
    headers: buildAuthHeaders(init?.headers),
    credentials: "include",
  });
  if (res.status === 401) {
    await createNewGuestSession();
    res = await fetch(targetUrl, {
      ...init,
      headers: buildAuthHeaders(init?.headers),
      credentials: "include",
    });
  }
  return res;
}
