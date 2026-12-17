import { apiUrl } from "../config/api";
import { authFetch, buildAuthHeaders } from "./guestAuth";
import { useAuthStore } from "../stores/authStore";
import { DEFAULT_GAME_ID } from "../constants/games";
import { downloadFromUrl } from "../utils/download";

export interface FileRecord {
  id: string;
  user_id?: string;
  type: "model" | "gameplay" | "playback";
  display_name: string;
  game: string;
  metadata: Record<string, any>;
  created_at: number;
}

export interface FilesPage {
  files: FileRecord[];
  next_cursor: string | null;
  has_more: boolean;
}

export async function fetchPrivateFiles(cursor?: string | null, limit = 16): Promise<FilesPage> {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  const r = await fetch(apiUrl(`/api/dashboard?${params.toString()}`), {
    credentials: "include",
    headers: buildAuthHeaders(),
  });
  if (r.status === 401) throw new Error("UNAUTHORIZED");
  if (r.status === 404) return { files: [], next_cursor: null, has_more: false };
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function fetchLocalDashboard(): Promise<FilesPage> {
  const r = await fetch(apiUrl("/api/dashboard"));
  if (!r.ok) throw new Error("Failed to fetch local dashboard");
  return r.json();
}

export async function listPrivateGameplays(): Promise<any[]> {
  const r = await authFetch("/api/private/gameplays");
  return r.ok ? r.json() : [];
}

export async function savePrivateGameplay(
  samples: any[],
  name?: string,
  game_id = DEFAULT_GAME_ID
): Promise<any> {
  const r = await fetch(apiUrl("/api/gameplay/save"), {
    method: "POST",
    headers: buildAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ name, samples, game_id }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new Error(data?.detail || data?.message || "Failed to save gameplay");
  }
  const auth = useAuthStore.getState();
  if (data?.user_id && (!auth.authenticated || auth.userId !== data.user_id)) {
    auth.setSession(data.user_id, "guest", typeof data.token === "string" ? data.token : undefined);
  }
  return data;
}

export async function getPrivateGameplay(fileId: string): Promise<any> {
  const r = await authFetch(`/api/private/gameplays/${encodeURIComponent(fileId)}`);
  if (!r.ok) throw new Error("Failed to fetch gameplay");
  return r.json();
}

export async function extractDataset(payload: {
  game_id: string;
  csv: string;
}): Promise<{ key: string; game: string; samples_count: number; features: string[] }> {
  const r = await authFetch("/api/datasets/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try {
      const err = await r.json();
      msg = err?.detail || err?.message || msg;
    } catch {
      msg = (await r.text().catch(() => "")) || msg;
    }
    throw new Error(msg);
  }
  return r.json();
}

export async function trainPrivateModel(payload: {
  dataset_key: string;
  model_type: string;
  game_id?: string;
  gameplay_id?: string | null;
  model_name?: string;
}): Promise<any> {
  const r = await authFetch("/api/models/train", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try {
      const err = await r.json();
      msg = err?.detail || err?.message || msg;
    } catch {
      msg = (await r.text().catch(() => "")) || msg;
    }
    throw new Error(msg);
  }
  return r.json();
}

export async function listPrivateModels(): Promise<any[]> {
  const r = await authFetch("/api/private/models");
  return r.ok ? r.json() : [];
}

export async function savePrivateRLModel(
  payload: Record<string, any>,
  endpoint = "/api/private/models/save-rl"
): Promise<any> {
  const r = await authFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.detail || "Failed to save RL model");
  return data;
}

export async function getPrivateModelInfo(fileId: string): Promise<any> {
  const r = await authFetch(`/api/private/models/${encodeURIComponent(fileId)}/info`);
  if (!r.ok) throw new Error(`Model info error: ${fileId}`);
  return r.json();
}

export async function fetchPrivateModelUrl(fileId: string): Promise<any> {
  const r = await authFetch(`/api/models/fetchurl?id=${encodeURIComponent(fileId)}`);
  if (!r.ok) {
    let msg = `Failed to fetch model URL (${r.status}): ${fileId}`;
    try {
      const err = await r.json();
      msg = err?.detail || err?.message || msg;
    } catch {
      // keep fallback message
    }
    throw new Error(msg);
  }
  return r.json();
}

export async function getPrivateModelSingleTree(fileId: string, idx: number): Promise<any> {
  const r = await authFetch(`/api/private/models/${encodeURIComponent(fileId)}/tree/${idx}`);
  if (!r.ok) throw new Error(`Model tree error: ${fileId} tree ${idx}`);
  return r.json();
}

export async function listPrivatePlaybacks(): Promise<any[]> {
  const r = await authFetch("/api/private/playbacks");
  return r.ok ? r.json() : [];
}

export async function savePrivatePlayback(
  model_name: string,
  steps: any[],
  playback_name?: string
): Promise<any> {
  const r = await authFetch("/api/private/playbacks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model_name, steps, playback_name }),
  });
  if (!r.ok) throw new Error("Failed to save playback");
  return r.json();
}

export async function getPrivatePlaybackMeta(fileId: string): Promise<any> {
  const r = await authFetch(`/api/private/playbacks/${encodeURIComponent(fileId)}/meta`);
  if (!r.ok) throw new Error("Playback meta error");
  return r.json();
}

export async function getPrivatePlaybackStep(fileId: string, stepNo: number): Promise<any> {
  const r = await authFetch(`/api/private/playbacks/${encodeURIComponent(fileId)}/step/${stepNo}`);
  if (!r.ok) throw new Error("Playback step error");
  return r.json();
}

export async function downloadDashboardResource(
  file: FileRecord,
  isLocal = false
): Promise<void> {
  const safeId = encodeURIComponent(file.id);
  const baseName = (file.display_name || file.id).replace(/[^a-zA-Z0-9_.\-]+/g, "_");
  if (!isLocal) {
    const ext =
      file.type === "model"
        ? file.metadata?.model?.endsWith(".json")
          ? ".json"
          : ".onnx"
        : ".csv";
    const filename = baseName.endsWith(ext) ? baseName : `${baseName}${ext}`;
    return downloadFromUrl(`/api/files/${safeId}/download`, filename, true);
  }
  if (file.type === "model") {
    return downloadFromUrl(`/api/models/${safeId}/download`, `${baseName}.onnx`, false);
  }
  if (file.type === "gameplay") {
    return downloadFromUrl(`/api/gameplays/${safeId}/download`, `${baseName}.csv`, false);
  }
  return downloadFromUrl(`/api/playbacks/${safeId}`, `${baseName}.csv`, false);
}

export async function downloadModelDataset(file: FileRecord, isLocal = false): Promise<void> {
  if (isLocal) {
    throw new Error("Dataset download is only available for saved private models");
  }
  const baseName = (file.display_name || file.id).replace(/[^a-zA-Z0-9_.\-]+/g, "_");
  return downloadFromUrl(`/api/files/${encodeURIComponent(file.id)}/dataset`, `${baseName}_dataset.csv`, true);
}

const RESOURCE_SEGMENT: Record<"model" | "gameplay" | "playback", string> = {
  model: "models",
  gameplay: "gameplays",
  playback: "playbacks",
};

export async function renameDashboardResource(
  kind: "model" | "gameplay" | "playback",
  fileId: string,
  displayName: string,
  isLocal = false
): Promise<{ ok: boolean; display_name: string }> {
  const safeId = encodeURIComponent(fileId);
  const url = isLocal ? `/api/${RESOURCE_SEGMENT[kind]}/${safeId}` : `/api/files/${safeId}`;
  const reqOpts: RequestInit = {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ display_name: displayName }),
  };
  const r = isLocal ? await fetch(apiUrl(url), reqOpts) : await authFetch(url, reqOpts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.detail || "Rename failed");
  return data;
}

export async function deleteDashboardResource(
  kind: "model" | "gameplay" | "playback",
  fileId: string,
  isLocal = false
): Promise<{ ok: boolean; deleted?: string }> {
  const safeId = encodeURIComponent(fileId);
  const url = isLocal ? `/api/${RESOURCE_SEGMENT[kind]}/${safeId}` : `/api/files/${safeId}`;
  const reqOpts: RequestInit = { method: "DELETE" };
  const r = isLocal ? await fetch(apiUrl(url), reqOpts) : await authFetch(url, reqOpts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.detail || "Delete failed");
  return data;
}
