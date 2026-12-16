import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import router from "./routes/index.js";

const app = express();
app.set("trust proxy", 1);

const allowedOrigins = env.CORS_ORIGIN
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : /^https?:\/\/.*/,
    credentials: true,
  })
);
app.use(express.json({ limit: "25mb" }));

app.use("/api", router);

export default app;