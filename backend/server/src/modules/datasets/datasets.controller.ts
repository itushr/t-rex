import type { RequestHandler } from "express";
import { prisma } from "../../config/database.js";
import { deleteR2Object, putR2Object } from "../../lib/r2.js";
import {
  InvalidDatasetCsvError,
  serializeSamplesToCsv,
  summarizeDatasetCsv,
} from "../../utils/csv.js";
import { inferGameName, InvalidGameError, makeR2Key, normalizeGameName } from "../../utils/game.js";
import { generateFileId } from "../../utils/id.js";
import type { ExtractDatasetBody } from "./datasets.validation.js";

/** Stores an extracted dataset CSV in R2, tracks it in unused_datasets, and returns the opaque end key. */
export const extractDataset: RequestHandler = async (_req, res) => {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ detail: "Unauthenticated" });
    return;
  }

  const body = (res.locals.validated as { body: ExtractDatasetBody }).body;
  const explicitGame = body.game_id ?? body.game;

  let gameId: string;
  try {
    if (explicitGame && explicitGame.trim().length > 0) {
      gameId = normalizeGameName(explicitGame);
    } else if (body.samples && body.samples.length > 0) {
      gameId = inferGameName(body.samples, null);
    } else {
      res.status(400).json({ detail: "game_id is required when uploading CSV directly" });
      return;
    }
  } catch (err) {
    if (err instanceof InvalidGameError) {
      res.status(400).json({ detail: err.message });
      return;
    }
    throw err;
  }

  let csvContent: string;
  let features: string[];
  let samplesCount: number;

  if (body.csv && body.csv.trim().length > 0) {
    try {
      const summary = summarizeDatasetCsv(body.csv);
      csvContent = summary.csv;
      features = summary.features;
      samplesCount = summary.samplesCount;
    } catch (err) {
      if (err instanceof InvalidDatasetCsvError) {
        res.status(400).json({ detail: err.message });
        return;
      }
      throw err;
    }
  } else {
    const rawSamples = body.samples ?? [];
    const sliced =
      body.start_idx !== undefined || body.end_idx !== undefined
        ? rawSamples.slice(body.start_idx ?? 0, body.end_idx ?? undefined)
        : rawSamples;

    if (sliced.length === 0) {
      res.status(400).json({ detail: "Sliced dataset cannot be empty" });
      return;
    }

    const selected = body.selected_features ?? undefined;
    const summary = serializeSamplesToCsv(sliced, selected);
    if (summary.features.length === 0) {
      res.status(400).json({ detail: "Dataset must contain at least one feature column" });
      return;
    }

    csvContent = summary.csv;
    features = summary.features;
    samplesCount = sliced.length;
  }

  let r2Key: string | null = null;

  try {
    const user = await prisma.users.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      res.status(401).json({ detail: "Unauthenticated" });
      return;
    }

    const datasetId = generateFileId();
    const endKey = `${datasetId}.csv`;
    const targetKey = makeR2Key(userId, gameId, "datasets", endKey);

    r2Key = await putR2Object(targetKey, csvContent, "text/csv");

    await prisma.unused_datasets.create({
      data: {
        id: datasetId,
        key: endKey,
        user_id: userId,
        game: gameId,
        r2_key: r2Key,
      },
    });

    // Return only the terminal object filename so storage layout stays internal.
    res.status(201).json({
      key: endKey,
      game: gameId,
      samples_count: samplesCount,
      features,
    });
  } catch (err) {
    if (r2Key) {
      await deleteR2Object(r2Key).catch((cleanupErr) => {
        console.error("error @module/datasets/extractDataset cleanup:", cleanupErr);
      });
    }
    console.error("error @module/datasets/extractDataset:", err);
    res.status(500).json({ detail: "Internal server error" });
  }
};
