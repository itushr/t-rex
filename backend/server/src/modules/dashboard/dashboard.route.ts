import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.js";
import { listFiles } from "./dashboard.controller.js";
import { listFilesSchema } from "./dashboard.validation.js";

const dashboardRouter = Router();

dashboardRouter.get("/", validate(listFilesSchema), requireAuth, listFiles);

export default dashboardRouter;
