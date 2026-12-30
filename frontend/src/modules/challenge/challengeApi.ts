import { apiUrl } from "@/config/api";
import { useAuthStore } from "@/stores/authStore";
import type { ChallengeData, ChallengeFileItem } from "./types";

interface ChallengeApiResponse {
  challenge_data?: ChallengeData;
  detail?: string;
}

interface ChallengeFilesResponse {
  files?: ChallengeFileItem[];
  detail?: string;
}

interface SaveDatasetResponse {
  file?: ChallengeFileItem;
  user_id?: string;
  token?: string;
  detail?: string;
}

export interface ChallengeFileDownloadResponse {
  file: ChallengeFileItem;
  url: string;
  expires_in: number;
}

export interface TrainChallengeImitationResponse {
  file: ChallengeFileItem;
  url: string;
  expires_in: number;
  metrics?: Record<string, unknown>;
  user_id?: string;
  token?: string;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const token = useAuthStore.getState().token;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function syncGuestSession(payload: { user_id?: string; token?: string } | null) {
  if (payload?.user_id && payload?.token) {
    useAuthStore.getState().setSession(payload.user_id, "guest", payload.token);
  }
}

export async function fetchChallengeById(
  id: string,
  signal?: AbortSignal
): Promise<ChallengeData> {
  const cleanId = id.trim();
  if (!cleanId) {
    throw new Error("Challenge ID is required");
  }

  const res = await fetch(
    apiUrl(`/api/challenges/${encodeURIComponent(cleanId)}`),
    {
      method: "GET",
      credentials: "include",
      headers: authHeaders(),
      signal,
    }
  );

  let payload: ChallengeApiResponse | null = null;
  try {
    payload = (await res.json()) as ChallengeApiResponse;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const detail =
      payload && typeof payload.detail === "string" && payload.detail.trim()
        ? payload.detail
        : res.status === 404
          ? "Challenge not found"
          : `Failed to load challenge (${res.status})`;
    throw new Error(detail);
  }

  const challenge =
    payload && payload.challenge_data
      ? payload.challenge_data
      : (payload as unknown as ChallengeData | null);

  if (!challenge || typeof challenge !== "object" || !challenge._id) {
    throw new Error("Invalid challenge response from server");
  }

  return challenge;
}

export async function fetchChallengeFiles(
  challengeId: string,
  type?: "dataset" | "model",
  signal?: AbortSignal
): Promise<ChallengeFileItem[]> {
  const qs = type ? `?type=${encodeURIComponent(type)}` : "";
  const res = await fetch(
    apiUrl(`/api/challenges/${encodeURIComponent(challengeId)}/files${qs}`),
    {
      method: "GET",
      credentials: "include",
      headers: authHeaders(),
      signal,
    }
  );

  let payload: ChallengeFilesResponse | null = null;
  try {
    payload = (await res.json()) as ChallengeFilesResponse;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new Error(payload?.detail || `Failed to fetch challenge files (${res.status})`);
  }

  return Array.isArray(payload?.files) ? payload.files : [];
}

export interface SaveChallengeDatasetBody {
  display_name?: string;
  features?: string[];
  feature_specs?: Record<string, unknown>;
  variables?: Record<string, unknown>;
  actions?: string[];
  game_settings?: Record<string, unknown>;
  samples: Array<{
    features: Record<string, boolean | number | string>;
    action: string;
  }>;
}

export async function saveChallengeDataset(
  challengeId: string,
  body: SaveChallengeDatasetBody
): Promise<ChallengeFileItem> {
  const res = await fetch(
    apiUrl(`/api/challenges/${encodeURIComponent(challengeId)}/datasets`),
    {
      method: "POST",
      credentials: "include",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    }
  );

  let payload: SaveDatasetResponse | null = null;
  try {
    payload = (await res.json()) as SaveDatasetResponse;
  } catch {
    payload = null;
  }

  if (!res.ok || !payload?.file) {
    throw new Error(payload?.detail || `Failed to save dataset (${res.status})`);
  }

  syncGuestSession(payload);
  return payload.file;
}

export async function fetchChallengeFileDownload(
  challengeId: string,
  fileId: string,
  signal?: AbortSignal
): Promise<ChallengeFileDownloadResponse> {
  const res = await fetch(
    apiUrl(
      `/api/challenges/${encodeURIComponent(challengeId)}/files/${encodeURIComponent(fileId)}`
    ),
    {
      method: "GET",
      credentials: "include",
      headers: authHeaders(),
      signal,
    }
  );

  const payload = (await res.json().catch(() => null)) as
    | (ChallengeFileDownloadResponse & { detail?: string })
    | null;

  if (!res.ok || !payload?.file || !payload?.url) {
    throw new Error(payload?.detail || `Failed to fetch model file (${res.status})`);
  }

  return payload;
}

export async function deleteChallengeFile(
  challengeId: string,
  fileId: string
): Promise<void> {
  const res = await fetch(
    apiUrl(
      `/api/challenges/${encodeURIComponent(challengeId)}/files/${encodeURIComponent(fileId)}`
    ),
    {
      method: "DELETE",
      credentials: "include",
      headers: authHeaders(),
    }
  );

  if (!res.ok) {
    const payload = (await res.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(payload?.detail || `Failed to delete file (${res.status})`);
  }
}

export interface TrainChallengeImitationBody {
  dataset_id?: string;
  test_dataset_index?: number;
  model?: string;
  display_name?: string;
  features?: string[];
  feature_specs?: Record<string, unknown>;
  states?: unknown;
  rewards?: unknown;
  actions?: string[];
  params?: Record<string, unknown>;
  game_settings?: Record<string, unknown>;
}

export async function trainChallengeImitation(
  challengeId: string,
  body: TrainChallengeImitationBody
): Promise<TrainChallengeImitationResponse> {
  const res = await fetch(
    apiUrl(`/api/challenges/${encodeURIComponent(challengeId)}/train`),
    {
      method: "POST",
      credentials: "include",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    }
  );

  const payload = (await res.json().catch(() => null)) as
    | (TrainChallengeImitationResponse & { detail?: string })
    | null;

  if (!res.ok || !payload?.file || !payload?.url) {
    throw new Error(payload?.detail || `Training failed (${res.status})`);
  }

  syncGuestSession(payload);
  return payload;
}

export interface EvaluateChallengeBody {
  connection_id?: string;
  model_file_id?: string;
  dataset_id?: string;
  test_dataset_index?: number;
  model?: string;
  display_name?: string;
  features?: string[];
  feature_specs?: Record<string, unknown>;
  states?: unknown;
  rewards?: unknown;
  actions?: string[];
  params?: Record<string, unknown>;
  game_settings?: Record<string, unknown>;
}

export interface SubmitChallengeResponse {
  job_id: string;
  play_count: number;
  gameplay_time_limit: number;
  training_time_limit: number;
  user_id?: string;
  token?: string;
}

export async function submitChallenge(
  challengeId: string,
  body: EvaluateChallengeBody
): Promise<SubmitChallengeResponse> {
  const res = await fetch(
    apiUrl(`/api/challenges/${encodeURIComponent(challengeId)}/submit`),
    {
      method: "POST",
      credentials: "include",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    }
  );

  const payload = (await res.json().catch(() => null)) as
    | (SubmitChallengeResponse & { detail?: string })
    | null;

  if (!res.ok || !payload?.job_id) {
    throw new Error(payload?.detail || `Submission failed (${res.status})`);
  }

  syncGuestSession(payload);
  return payload;
}

export interface RunChallengeTestResponse {
  file: ChallengeFileItem;
  url: string;
  metrics?: Record<string, unknown>;
  score: number;
  scores: number[];
  limiting: string;
  gameplay_time_limit: number;
  elapsed_ms: number;
  user_id?: string;
  token?: string;
}

export async function runChallengeTest(
  challengeId: string,
  body: EvaluateChallengeBody
): Promise<RunChallengeTestResponse> {
  const res = await fetch(
    apiUrl(`/api/challenges/${encodeURIComponent(challengeId)}/test`),
    {
      method: "POST",
      credentials: "include",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    }
  );

  const payload = (await res.json().catch(() => null)) as
    | (RunChallengeTestResponse & { detail?: string })
    | null;

  if (!res.ok || !payload?.file) {
    throw new Error(payload?.detail || `Test run failed (${res.status})`);
  }

  syncGuestSession(payload);
  return payload;
}
