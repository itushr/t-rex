import { randomBytes } from "node:crypto";

export function generateGuestUserId(): string {
  return `gst_${randomBytes(6).toString("hex")}`;
}

export function generateFileId(): string {
  const msHex = Date.now().toString(16).padStart(13, "0");
  const randHex = randomBytes(6).toString("hex").slice(0, 11);
  return `${msHex}${randHex}`;
}
