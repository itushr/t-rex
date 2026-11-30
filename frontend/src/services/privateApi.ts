import { authFetch } from "./guestAuth";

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

export async function savePrivateGameplay(samples: any[], name?: string, game_id = "dino"): Promise<any> {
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

export async function savePrivateTrainedModel(payload: any): Promise<any> {
  const r = await authFetch("/api/private/models/save-tree", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const d = data.detail;
    throw new Error(typeof d === "string" ? d : (d ? JSON.stringify(d) : `Save model error: ${r.status}`));
  }
  return data;
}

export const trainPrivateModel = savePrivateTrainedModel;

export async function listPrivateModels(): Promise<any[]> {
  const r = await authFetch("/api/private/models");
  return r.ok ? r.json() : [];
}

export async function savePrivateQTableModel(payload: {
  model_name?: string; game_id?: string; q_table: any; actions?: string[]; features?: string[]; tries?: number;
}): Promise<any> {
  const r = await authFetch("/api/private/models/save-qtable", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || "Failed to save Q-table model");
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
