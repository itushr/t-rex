import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.js";
import { fetchModelUrl, trainModel } from "./models.controller.js";
import { fetchModelUrlSchema, trainModelSchema } from "./models.validation.js";

const modelsRouter = Router();

modelsRouter.get("/fetchurl", validate(fetchModelUrlSchema), requireAuth, fetchModelUrl);
modelsRouter.post("/train", validate(trainModelSchema), requireAuth, trainModel);

export default modelsRouter;
