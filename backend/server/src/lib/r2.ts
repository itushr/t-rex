import { createHash, createHmac } from "node:crypto";
import { env } from "../config/env.js";

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function encodeRfc3986Segment(segment: string): string {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeR2Path(rawPath: string): string {
  return rawPath
    .replace(/^\/+/, "")
    .split("/")
    .filter((seg) => seg.length > 0)
    .map(encodeRfc3986Segment)
    .join("/");
}

function formatAmzDate(date = new Date()): { amzDate: string; dateStamp: string } {
  const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function deriveSigningKey(dateStamp: string, region = "auto", service = "s3"): Buffer {
  const kDate = hmacSha256(`AWS4${env.R2_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

function assertR2Config() {
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) {
    throw new Error("Missing Cloudflare R2 credentials configuration");
  }
  if (!env.R2_PRIVATE_BUCKET_NAME) {
    throw new Error("Missing R2_PRIVATE_BUCKET_NAME configuration");
  }
}

async function signedR2Fetch(
  method: "PUT" | "GET" | "DELETE",
  key: string,
  body?: Buffer,
  contentType?: string
): Promise<Response> {
  assertR2Config();

  const cleanKey = key.replace(/^\/+/, "");
  const host = `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeR2Path(env.R2_PRIVATE_BUCKET_NAME)}/${encodeR2Path(cleanKey)}`;
  const url = `https://${host}${canonicalUri}`;

  const payload = body ?? Buffer.alloc(0);
  const payloadHash = sha256Hex(payload);
  const { amzDate, dateStamp } = formatAmzDate();

  const headersToSign: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    headersToSign["content-type"] = contentType;
  }

  const sortedHeaderNames = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderNames
    .map((name) => `${name}:${(headersToSign[name] ?? "").trim()}\n`)
    .join("");
  const signedHeaders = sortedHeaderNames.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const region = "auto";
  const service = "s3";
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kSigning = deriveSigningKey(dateStamp, region, service);
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${env.R2_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const requestHeaders: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (contentType) {
    requestHeaders["Content-Type"] = contentType;
  }

  return fetch(url, {
    method,
    headers: requestHeaders,
    ...(body ? { body: new Uint8Array(body) } : {}),
  });
}

/** Uploads bytes to Cloudflare R2 under the private bucket and returns the normalized key. */
export async function putR2Object(
  key: string,
  data: Buffer | string,
  contentType = "application/octet-stream"
): Promise<string> {
  const cleanKey = key.replace(/^\/+/, "");
  const body = typeof data === "string" ? Buffer.from(data, "utf8") : data;
  const res = await signedR2Fetch("PUT", cleanKey, body, contentType);
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`R2 PUT failed (${res.status}) for ${cleanKey}: ${errBody}`);
  }
  return cleanKey;
}

/** Downloads object bytes from Cloudflare R2 under the private bucket. */
export async function getR2Object(key: string): Promise<Buffer> {
  const cleanKey = key.replace(/^\/+/, "");
  const res = await signedR2Fetch("GET", cleanKey);
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`R2 GET failed (${res.status}) for ${cleanKey}: ${errBody}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/** Deletes an object from Cloudflare R2 under the private bucket. */
export async function deleteR2Object(key: string): Promise<boolean> {
  const cleanKey = key.replace(/^\/+/, "");
  const res = await signedR2Fetch("DELETE", cleanKey);
  if (!res.ok && res.status !== 404) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`R2 DELETE failed (${res.status}) for ${cleanKey}: ${errBody}`);
  }
  return true;
}

/** Generates a SigV4 presigned GET URL for an object in the private R2 bucket. */
export function createR2PresignedGetUrl(key: string, expiresSeconds = 300): string {
  assertR2Config();

  const ttl = Math.max(1, Math.min(604_800, Math.floor(expiresSeconds)));
  const cleanKey = key.replace(/^\/+/, "");
  const host = `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeR2Path(env.R2_PRIVATE_BUCKET_NAME)}/${encodeR2Path(cleanKey)}`;

  const { amzDate, dateStamp } = formatAmzDate();
  const region = "auto";
  const service = "s3";
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const queryParams: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${env.R2_ACCESS_KEY_ID}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(ttl)],
    ["X-Amz-SignedHeaders", "host"],
  ];

  const canonicalQueryString = queryParams
    .map(([k, v]) => `${encodeRfc3986Segment(k)}=${encodeRfc3986Segment(v)}`)
    .join("&");

  const canonicalRequest = [
    "GET",
    canonicalUri,
    canonicalQueryString,
    `host:${host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kSigning = deriveSigningKey(dateStamp, region, service);
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  return `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}
