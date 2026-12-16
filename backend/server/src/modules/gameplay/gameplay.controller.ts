import type { RequestHandler } from "express";
import { prisma } from "../../config/database.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { deleteR2Object, putR2Object } from "../../lib/r2.js";
import { serializeSamplesToCsv } from "../../utils/csv.js";
import { inferGameName, InvalidGameError, makeR2Key } from "../../utils/game.js";
import { resolveOrCreateGuestUser } from "../../utils/guestSession.js";
import { generateFileId } from "../../utils/id.js";
import type { SaveGameplayBody } from "./gameplay.validation.js";

export const saveGameplay: RequestHandler = async (req, res) => {
  const body = (res.locals.validated as { body: SaveGameplayBody }).body;
  const samples = body.samples;

  let gameId: string;
  try {
    gameId = inferGameName(samples, body.game_id ?? body.game);
  } catch (err) {
    if (err instanceof InvalidGameError) {
      res.status(400).json({ detail: err.message });
      return;
    }
    throw err;
  }

  const { csv, columns, features, actions } = serializeSamplesToCsv(samples);
  if (columns.length === 0) {
    res.status(400).json({ detail: "Gameplay samples contain no fields" });
    return;
  }

  let r2Key: string | null = null;

  try {
    const existingUserId = res.locals.userId as string | undefined;
    const session = await resolveOrCreateGuestUser(req, res, existingUserId);

    const fileId = generateFileId();
    const targetKey = makeR2Key(session.userId, gameId, "gameplays", `${fileId}.csv`);

    r2Key = await putR2Object(targetKey, csv, "text/csv");

    const rawName = (body.name ?? body.display_name ?? "").trim();
    const displayName = (rawName || `gameplay_${Math.floor(Date.now() / 1000)}`).slice(0, 128);

    const metadata = {
      gameplay: r2Key,
      info: {
        features,
        actions,
        samples_count: samples.length,
      },
    } satisfies Prisma.InputJsonObject;

    const record = await prisma.files.create({
      data: {
        id: fileId,
        user_id: session.userId,
        type: "gameplay",
        display_name: displayName,
        game: gameId,
        metadata,
      },
    });

    res.status(201).json({
      id: record.id,
      name: record.id,
      user_id: record.user_id,
      display_name: record.display_name,
      game: record.game,
      samples_count: samples.length,
      metadata: record.metadata,
      ...(session.token ? { token: session.token } : {}),
    });
  } catch (err) {
    if (r2Key) {
      await deleteR2Object(r2Key).catch((cleanupErr) => {
        console.error("error @module/gameplay/saveGameplay cleanup:", cleanupErr);
      });
    }
    console.error("error @module/gameplay/saveGameplay:", err);
    res.status(500).json({ detail: "Internal server error" });
  }
};
