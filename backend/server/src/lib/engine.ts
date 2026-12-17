import { env } from "../config/env.js";

export interface EngineTrainPayload {
  user_id: string;
  game: string;
  dataset_key: string;
  model_type: string;
  max_depth?: number;
  min_samples_leaf?: number;
  min_samples_split?: number;
}

export interface EngineTrainResult {
  id: string;
  key: string;
  model_type: string;
  game: string;
  accuracy: number;
  samples: number;
  features: string[];
  numeric_features: string[];
  type_features: string[];
  categories: Record<string, string[]>;
  actions: string[];
}

export class EngineClientError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "EngineClientError";
    this.status = status;
  }
}

/** Forwards a model training request to the Rust engine HTTP service. */
export async function trainModelOnEngine(payload: EngineTrainPayload): Promise<EngineTrainResult> {
  const res = await fetch(`${env.ENGINE_URL}/train`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const detail =
      (typeof data?.detail === "string" && data.detail) ||
      (typeof data?.message === "string" && data.message) ||
      `Engine request failed (${res.status})`;
    throw new EngineClientError(res.status, detail);
  }

  if (
    !data ||
    typeof data.id !== "string" ||
    typeof data.key !== "string" ||
    typeof data.model_type !== "string"
  ) {
    throw new EngineClientError(502, "Invalid response returned by training engine");
  }

  return data as unknown as EngineTrainResult;
}
