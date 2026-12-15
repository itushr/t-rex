import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "./env.js";

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  min: 1,
  idleTimeoutMillis: 300_000,
  keepAlive: true,
});

pool.on("error", (err) => {
  console.error("Unexpected idle PostgreSQL pool error:", err);
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({
  adapter,
});

export async function warmDatabase(): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.warn("Initial database warmup failed:", err);
  }
}