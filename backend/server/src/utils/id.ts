import { randomBytes } from "node:crypto";

export function generateGuestUserId(): string {
  return `gst_${randomBytes(6).toString("hex")}`;
}
