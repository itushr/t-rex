import { Router } from "express";
import authRouter from "../modules/auth/auth.route.js";
import dashboardRouter from "../modules/dashboard/dashboard.route.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    message: "server is fuckin' live",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRouter);
router.use("/dashboard", dashboardRouter);

export default router;