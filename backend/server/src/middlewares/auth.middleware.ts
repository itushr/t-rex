import type { RequestHandler } from "express";
import { AuthTokenError, decodeGuestToken } from "../lib/jwt.js";
import { extractAuthToken } from "../utils/cookies.js";

export const requireAuth: RequestHandler = (req, res, next) => {
  const raw = extractAuthToken(req);
  if (!raw) {
    res.status(401).json({ detail: "Authentication session required" });
    return;
  }

  try {
    const userId = decodeGuestToken(raw);
    res.locals.userId = userId;
    next();
  } catch (err) {
    const detail = err instanceof AuthTokenError ? err.message : "Invalid or expired session token";
    res.status(401).json({ detail });
  }
};

export const authMiddleware = requireAuth;
