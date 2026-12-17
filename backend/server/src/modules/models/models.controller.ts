import type { RequestHandler } from "express";
import { prisma } from "../../config/database.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { EngineClientError, trainModelOnEngine } from "../../lib/engine.js";
import { createR2PresignedGetUrl, deleteR2Object } from "../../lib/r2.js";
import { InvalidGameError, makeR2Key, normalizeGameName } from "../../utils/game.js";
import { normalizeTrainModelType, UnsupportedModelError } from "../../utils/model.js";
import type { FetchModelUrlQuery, TrainModelBody } from "./models.validation.js";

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

/** Validates model support, delegates training to the Rust engine, registers the model, and clears unused_datasets. */
export const trainModel: RequestHandler = async (_req, res) => {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ detail: "Unauthenticated" });
    return;
  }

  const body = (res.locals.validated as { body: TrainModelBody }).body;

  let modelType: string;
  try {
    modelType = normalizeTrainModelType(body.model_type);
  } catch (err) {
    if (err instanceof UnsupportedModelError) {
      res.status(400).json({ detail: err.message });
      return;
    }
    throw err;
  }

  let explicitGame: string | null = null;
  const rawGame = body.game_id ?? body.game;
  if (rawGame && rawGame.trim().length > 0) {
    try {
      explicitGame = normalizeGameName(rawGame);
    } catch (err) {
      if (err instanceof InvalidGameError) {
        res.status(400).json({ detail: err.message });
        return;
      }
      throw err;
    }
  }

  let modelR2Key: string | null = null;

  try {
    const [user, unusedDataset] = await Promise.all([
      prisma.users.findUnique({
        where: { id: userId },
        select: { id: true },
      }),
      prisma.unused_datasets.findFirst({
        where: {
          key: body.dataset_key,
          user_id: userId,
        },
      }),
    ]);

    if (!user) {
      res.status(401).json({ detail: "Unauthenticated" });
      return;
    }

    const gameId = explicitGame ?? unusedDataset?.game ?? null;
    if (!gameId) {
      res.status(400).json({ detail: "game_id is required" });
      return;
    }

    const engineResult = await trainModelOnEngine({
      user_id: userId,
      game: gameId,
      dataset_key: body.dataset_key,
      model_type: modelType,
      ...(body.max_depth !== undefined ? { max_depth: body.max_depth } : {}),
      ...(body.min_samples_leaf !== undefined ? { min_samples_leaf: body.min_samples_leaf } : {}),
      ...(body.min_samples_split !== undefined ? { min_samples_split: body.min_samples_split } : {}),
    });

    modelR2Key = makeR2Key(userId, gameId, "models", engineResult.key);
    const datasetR2Key = unusedDataset?.r2_key ?? makeR2Key(userId, gameId, "datasets", body.dataset_key);

    const rawName = (body.model_name ?? "").trim();
    const displayName = (rawName || `model_${Math.floor(Date.now() / 1000)}`).slice(0, 128);

    const metadata = {
      model: modelR2Key,
      pickle: null,
      dataset: datasetR2Key,
      model_type: engineResult.model_type,
      info: {
        accuracy: engineResult.accuracy,
        features: engineResult.features,
        numeric_features: engineResult.numeric_features,
        type_features: engineResult.type_features,
        categories: engineResult.categories,
        actions: engineResult.actions,
        samples: engineResult.samples,
        gameplay_id: body.gameplay_id ?? null,
      },
    } satisfies Prisma.InputJsonObject;

    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.files.create({
        data: {
          id: engineResult.id,
          user_id: userId,
          type: "model",
          display_name: displayName,
          game: gameId,
          metadata,
        },
      });

      await tx.unused_datasets.deleteMany({
        where: {
          key: body.dataset_key,
          user_id: userId,
        },
      });

      return created;
    });

    res.status(201).json({
      id: record.id,
      model_name: record.id,
      display_name: record.display_name,
      game: record.game,
      accuracy: engineResult.accuracy,
      samples: engineResult.samples,
      features: engineResult.features,
      actions: engineResult.actions,
      model_type: engineResult.model_type,
      key: engineResult.key,
      metadata: record.metadata,
    });
  } catch (err) {
    if (modelR2Key) {
      await deleteR2Object(modelR2Key).catch((cleanupErr) => {
        console.error("error @module/models/trainModel cleanup:", cleanupErr);
      });
    }
    if (err instanceof EngineClientError) {
      if (err.status >= 400 && err.status < 500) {
        res.status(err.status).json({ detail: err.message });
        return;
      }
      console.error("error @module/models/trainModel engine:", err);
      res.status(502).json({ detail: err.message });
      return;
    }
    console.error("error @module/models/trainModel:", err);
    res.status(500).json({ detail: "Internal server error" });
  }
};
