import express from "express";
import cors from "cors";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
    res.status(200).json({
        message: "server is fuckin' live!",
        timestamp: new Date().toISOString(),
    });
});

export default app;