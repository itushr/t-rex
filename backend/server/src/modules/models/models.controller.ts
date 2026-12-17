import type { RequestHandler } from "express";
import { prisma } from "../../config/database.js";
import { createR2PresignedGetUrl } from "../../lib/r2.js";
import type { FetchModelUrlQuery } from "./models.validation.js";

const MODEL_URL_TTL_SECONDS = 300;

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Resolves an authenticated user's model metadata and returns a presigned R2 GET URL. */
export const fetchModelUrl: RequestHandler = async (_req, res) => {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ detail: "Unauthenticated" });
    return;
  }

  const query = (res.locals.validated as { query: FetchModelUrlQuery }).query;
  const modelId = (query.id ?? query.file_id ?? query.model_id)!;

  try {
    const record = await prisma.files.findFirst({
      where: {
        id: modelId,
        user_id: userId,
        type: "model",
      },
    });

    if (!record) {
      res.status(404).json({ detail: "Model not found" });
      return;
    }

    const meta = asRecord(record.metadata);
    const modelKey = typeof meta.model === "string" ? meta.model.trim() : "";
    if (!modelKey) {
      res.status(404).json({ detail: "Model artifact not found" });
      return;
    }

    const info = asRecord(meta.info);
    const modelType = typeof meta.model_type === "string" ? meta.model_type : "unknown";
    const signedUrl = createR2PresignedGetUrl(modelKey, MODEL_URL_TTL_SECONDS);

    res.status(200).json({
      id: record.id,
      name: record.id,
      display_name: record.display_name,
      model_type: modelType,
      game_id: record.game,
      url: signedUrl,
      expires_in: MODEL_URL_TTL_SECONDS,
      features: asArray(info.features),
      numeric_features: asArray(info.numeric_features),
      type_features: asArray(info.type_features),
      categories: asRecord(info.categories),
      actions: asArray(info.actions),
      accuracy: info.accuracy ?? null,
      tries: info.tries ?? null,
      input_dim: info.input_dim ?? null,
      layer_shape: info.layer_shape ?? null,
      telemetry: info.telemetry ?? null,
      normalization: info.normalization ?? null,
    });
  } catch (err) {
    console.error("error @module/models/fetchModelUrl:", err);
    res.status(500).json({ detail: "Internal server error" });
  }
};
