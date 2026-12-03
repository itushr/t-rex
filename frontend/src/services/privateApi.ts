import { authFetch } from "./guestAuth";
import { DEFAULT_GAME_ID } from "../constants/games";
import { downloadFromUrl } from "../utils/download";

export async function fetchPrivateDashboard(): Promise<any> {
  const r = await authFetch("/api/private/dashboard");
  if (!r.ok) throw new Error(r.status === 401 ? "UNAUTHORIZED" : "Failed to fetch dashboard");
  return r.json();
}

export async function fetchLocalDashboard(): Promise<any> {
  const r = await fetch("/api/dashboard");
  if (!r.ok) throw new Error("Failed to fetch local dashboard");
  return r.json();
}

export async function listPrivateGameplays(): Promise<any[]> {
  const r = await authFetch("/api/private/gameplays");
  return r.ok ? r.json() : [];
}

export async function savePrivateGameplay(samples: any[], name?: string, game_id = DEFAULT_GAME_ID): Promise<any> {
  const r = await authFetch("/api/private/gameplays", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, samples, game_id }),
  });
  if (!r.ok) throw new Error("Failed to save gameplay");
  return r.json();
}

export async function getPrivateGameplay(name: string): Promise<any> {
  const r = await authFetch(`/api/private/gameplays/${name}`);
  if (!r.ok) throw new Error("Failed to fetch gameplay");
  return r.json();
}

export async function trainPrivateModel(payload: any): Promise<any> {
  const r = await authFetch("/api/private/models/train", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try { msg = (await r.json()).detail || msg; } catch { msg = (await r.text().catch(() => "")) || msg; }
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
  endpoint = "/api/private/models/save-qtable"
): Promise<any> {
  const r = await authFetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.detail || "Failed to save RL model");
  return data;
}

export async function getPrivateModelInfo(name: string): Promise<any> {
  const r = await authFetch(`/api/private/models/${name}/info`);
  if (!r.ok) throw new Error(`Model info error: ${name}`);
  return r.json();
}

export async function getPrivateModelSingleTree(name: string, idx: number): Promise<any> {
  const r = await authFetch(`/api/private/models/${name}/tree/${idx}`);
  if (!r.ok) throw new Error(`Model tree error: ${name} tree ${idx}`);
  return r.json();
}

export async function listPrivatePlaybacks(): Promise<any[]> {
  const r = await authFetch("/api/private/playbacks");
  return r.ok ? r.json() : [];
}

export async function savePrivatePlayback(model_name: string, steps: any[], playback_name?: string): Promise<any> {
  const r = await authFetch("/api/private/playbacks", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model_name, steps, playback_name }),
  });
  if (!r.ok) throw new Error("Failed to save playback");
  return r.json();
}

export async function getPrivatePlaybackMeta(name: string): Promise<any> {
  const r = await authFetch(`/api/private/playbacks/${name}/meta`);
  return r.ok ? r.json() : (() => { throw new Error("Playback meta error"); })();
}

export async function getPrivatePlaybackStep(name: string, stepNo: number): Promise<any> {
  const r = await authFetch(`/api/private/playbacks/${name}/step/${stepNo}`);
  return r.ok ? r.json() : (() => { throw new Error("Playback step error"); })();
}

export async function downloadDashboardResource(
  kind: "model" | "gameplay" | "playback",
  ident: string,
  isLocal = false
): Promise<void> {
  const safeIdent = encodeURIComponent(ident);
  if (kind === "model") {
    const url = isLocal ? `/api/models/${safeIdent}/download` : `/api/private/models/${safeIdent}/download`;
    return downloadFromUrl(url, `${ident}.onnx`, !isLocal);
  }
  if (kind === "gameplay") {
    const url = isLocal ? `/api/gameplays/${safeIdent}/download` : `/api/private/gameplays/${safeIdent}/download`;
    return downloadFromUrl(url, `${ident}.csv`, !isLocal);
  }
  const url = isLocal ? `/api/playbacks/${safeIdent}` : `/api/private/playbacks/${safeIdent}/download`;
  return downloadFromUrl(url, `${ident}.json`, !isLocal);
}

export async function downloadModelDataset(ident: string, isLocal = false): Promise<void> {
  if (isLocal) {
    throw new Error("Dataset download is only available for saved private models");
  }
  const url = `/api/private/models/${encodeURIComponent(ident)}/dataset`;
  return downloadFromUrl(url, `${ident}_dataset.csv`, true);
}

const RESOURCE_SEGMENT: Record<"model" | "gameplay" | "playback", string> = {
  model: "models",
  gameplay: "gameplays",
  playback: "playbacks",
};

export async function renameDashboardResource(
  kind: "model" | "gameplay" | "playback",
  ident: string,
  displayName: string,
  isLocal = false
): Promise<{ ok: boolean; display_name: string }> {
  const seg = RESOURCE_SEGMENT[kind];
  const prefix = isLocal ? `/api/${seg}` : `/api/private/${seg}`;
  const url = `${prefix}/${encodeURIComponent(ident)}`;
  const reqOpts: RequestInit = {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ display_name: displayName }),
  };
  const r = isLocal ? await fetch(url, reqOpts) : await authFetch(url, reqOpts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.detail || "Rename failed");
  return data;
}

export async function deleteDashboardResource(
  kind: "model" | "gameplay" | "playback",
  ident: string,
  isLocal = false
): Promise<{ ok: boolean; deleted?: string }> {
  const seg = RESOURCE_SEGMENT[kind];
  const prefix = isLocal ? `/api/${seg}` : `/api/private/${seg}`;
  const url = `${prefix}/${encodeURIComponent(ident)}`;
  const reqOpts: RequestInit = { method: "DELETE" };
  const r = isLocal ? await fetch(url, reqOpts) : await authFetch(url, reqOpts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.detail || "Delete failed");
  return data;
}
