import type { Request, Response } from "express";
import { prisma } from "../config/database.js";
import { createGuestToken } from "../lib/jwt.js";
import { setSessionCookie } from "./cookies.js";
import { generateGuestUserId } from "./id.js";

export interface ResolvedSession {
  userId: string;
  isNewGuest: boolean;
  token?: string;
}

function isPrismaNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "P2025";
}

/** Resolves an existing authenticated user or creates a new guest user and sets its session cookie. */
export async function resolveOrCreateGuestUser(
  req: Request,
  res: Response,
  existingUserId?: string
): Promise<ResolvedSession> {
  const now = new Date();

  if (existingUserId) {
    try {
      const user = await prisma.users.update({
        where: { id: existingUserId },
        data: { last_active: now },
        select: { id: true },
      });
      return { userId: user.id, isNewGuest: false };
    } catch (err) {
      if (!isPrismaNotFound(err)) {
        throw err;
      }
      // Fall through to create a fresh guest user if the token references a missing DB user.
    }
  }

  const user = await prisma.users.create({
    data: {
      id: generateGuestUserId(),
      type: "guest",
      name: null,
      email: null,
      password: null,
      created_at: now,
      last_active: now,
    },
    select: { id: true },
  });

  const token = createGuestToken(user.id);
  setSessionCookie(res, req, token);

  return { userId: user.id, isNewGuest: true, token };
}
