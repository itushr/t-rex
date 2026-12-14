import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { generateGuestUserId } from "../utils/id.js";

export const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

const JWT_HEADER_B64 = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");

export class AuthTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthTokenError";
  }
}

export function createGuestToken(userId?: string): string {
  const uid = userId || generateGuestUserId();
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const payloadB64 = Buffer.from(JSON.stringify({ sub: uid, exp })).toString("base64url");
  const signingInput = `${JWT_HEADER_B64}.${payloadB64}`;
  const signatureB64 = createHmac("sha256", env.JWT_SECRET).update(signingInput).digest("base64url");
  return `${signingInput}.${signatureB64}`;
}

export function decodeGuestToken(token: string): string {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new AuthTokenError("Invalid or expired session token");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new AuthTokenError("Invalid or expired session token");
  }

  let header: unknown;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
  } catch {
    throw new AuthTokenError("Invalid or expired session token");
  }

  if (typeof header !== "object" || header === null || (header as Record<string, unknown>).alg !== "HS256") {
    throw new AuthTokenError("Invalid or expired session token");
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = createHmac("sha256", env.JWT_SECRET).update(signingInput).digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(signatureB64, "base64url");
  } catch {
    throw new AuthTokenError("Invalid or expired session token");
  }

  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    throw new AuthTokenError("Invalid or expired session token");
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    throw new AuthTokenError("Invalid or expired session token");
  }

  if (typeof payload !== "object" || payload === null) {
    throw new AuthTokenError("Invalid or expired session token");
  }

  const record = payload as Record<string, unknown>;
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof record.exp !== "number" || !Number.isFinite(record.exp) || record.exp <= nowSec) {
    throw new AuthTokenError("Invalid or expired session token");
  }

  if (typeof record.sub !== "string" || record.sub.length === 0) {
    throw new AuthTokenError("Invalid token subject");
  }

  return record.sub;
}
