import { apiUrl } from "../../config/api";
import { authFetch, buildAuthHeaders } from "../../services/guestAuth";

export interface DashboardFileResponse {
  id: string;
  user_id: string;
  display_name: string;
  list: boolean;
  game: string;
  type: "dataset" | "model";
  config: Record<string, unknown>;
  key: string;
  timestamp: string;
  url: string;
  expires_in: number;
}

export interface DashboardListItem {
  id: string;
  display_name: string;
  game: string;
  type: "dataset" | "model";
  config: Record<string, unknown>;
  timestamp: string;
}

export interface DashboardFilesPage {
  files: DashboardListItem[];
  next_cursor: string | null;
  has_more: boolean;
}

export interface ModelTestResult {
  limiting: "time" | "episode";
  scores: number[];
}

export async function testDashboardModel(
  modelId: string,
  gameId?: string,
  signal?: AbortSignal
): Promise<ModelTestResult> {
  const res = await authFetch("/api/models/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model_id: modelId, game_id: gameId }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail || `Failed to test model (${res.status})`);
  }
  return {
    limiting: data?.limiting === "time" ? "time" : "episode",
    scores: Array.isArray(data?.scores) ? (data.scores as number[]) : [],
  };
}

export async function fetchDashboardFile(id: string): Promise<DashboardFileResponse> {
  const res = await authFetch("/api/files/fetch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail || `Failed to fetch file (${res.status})`);
  }
  return data as DashboardFileResponse;
}

export async function fetchDashboardFilesList(
  cursor?: string | null,
  limit = 25,
  type?: "dataset" | "model",
  signal?: AbortSignal
): Promise<DashboardFilesPage> {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  if (type) params.set("type", type);

  const res = await fetch(apiUrl(`/api/files/list?${params.toString()}`), {
    credentials: "include",
    headers: buildAuthHeaders(),
    signal,
  });

  if (res.status === 401) throw new Error("UNAUTHORIZED");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail || `Failed to list files (${res.status})`);
  }

  return {
    files: Array.isArray(data?.files) ? (data.files as DashboardListItem[]) : [],
    next_cursor: typeof data?.next_cursor === "string" ? data.next_cursor : null,
    has_more: Boolean(data?.has_more),
  };
}
