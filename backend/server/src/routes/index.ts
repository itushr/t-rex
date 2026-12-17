import { Router } from "express";
import authRouter from "../modules/auth/auth.route.js";
import dashboardRouter from "../modules/dashboard/dashboard.route.js";
import datasetsRouter from "../modules/datasets/datasets.route.js";
import gameplayRouter from "../modules/gameplay/gameplay.route.js";
import modelsRouter from "../modules/models/models.route.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    message: "server is fuckin' live",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRouter);
router.use("/dashboard", dashboardRouter);
router.use("/datasets", datasetsRouter);
router.use("/gameplay", gameplayRouter);
router.use("/models", modelsRouter);

export default router;