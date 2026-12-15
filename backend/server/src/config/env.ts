import "dotenv/config";

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  DATABASE_URL: process.env.DATABASE_URL!,
  JWT_SECRET: process.env.JWT_SECRET || "dino-guest-secret-key-2026-secure-32b",
  CORS_ORIGIN: process.env.CORS_ORIGIN || "",
};