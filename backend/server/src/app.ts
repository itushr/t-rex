import express from "express";
import cors from "cors";
import router from "./routes/index.js";

const app = express();

app.use(
  cors({
    origin: /^https?:\/\/.*/,
    credentials: true,
  })
);
app.use(express.json());

app.use("/api", router);

export default app;