import { Router } from "express";
import authRouter from "../modules/auth/auth.route.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    message: "server is fuckin' live",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRouter);

export default router;