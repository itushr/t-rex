import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.js";
import { extractDataset } from "./datasets.controller.js";
import { extractDatasetSchema } from "./datasets.validation.js";

const datasetsRouter = Router();

datasetsRouter.post("/extract", validate(extractDatasetSchema), requireAuth, extractDataset);

export default datasetsRouter;
