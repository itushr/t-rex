import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.js";
import { fetchModelUrl } from "./models.controller.js";
import { fetchModelUrlSchema } from "./models.validation.js";

const modelsRouter = Router();

modelsRouter.get("/fetchurl", validate(fetchModelUrlSchema), requireAuth, fetchModelUrl);

export default modelsRouter;
