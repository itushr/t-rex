import type { RequestHandler } from "express";
import { prisma } from "../../config/database.js";
import type { filesModel } from "../../generated/prisma/models/files.js";
import type { ListFilesQuery } from "./dashboard.validation.js";

const DEFAULT_PAGE_LIMIT = 16;

function parseCreatedAt(id: string): number | null {
  if (id.length < 13) return null;
  const prefix = id.slice(0, 13);
  if (!/^[0-9a-fA-F]{13}$/.test(prefix)) return null;
  const ms = Number.parseInt(prefix, 16);
  return Number.isFinite(ms) ? ms / 1000 : null;
}

function serializeFileRecord(rec: filesModel) {
  return {
    id: rec.id,
    user_id: rec.user_id,
    type: rec.type,
    display_name: rec.display_name,
    game: rec.game,
    metadata: rec.metadata,
    created_at: parseCreatedAt(rec.id),
  };
}

export const listFiles: RequestHandler = async (_req, res) => {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ detail: "Unauthenticated" });
    return;
  }

  const query = (res.locals.validated as { query?: ListFilesQuery } | undefined)?.query ?? {};
  const pageSize = query.limit ?? DEFAULT_PAGE_LIMIT;
  const cursor = query.cursor;
  const fileType = query.type;

  try {
    const rows = await prisma.files.findMany({
      where: {
        user_id: userId,
        ...(fileType ? { type: fileType } : {}),
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
      orderBy: { id: "asc" },
      take: pageSize + 1,
    });

    const hasMore = rows.length > pageSize;
    const items = hasMore ? rows.slice(0, pageSize) : rows;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    res.status(200).json({
      files: items.map(serializeFileRecord),
      next_cursor: nextCursor,
      has_more: hasMore,
    });
  } catch (err) {
    console.error("error @module/dashboard/listFiles:", err);
    res.status(500).json({ detail: "Internal server error" });
  }
};
