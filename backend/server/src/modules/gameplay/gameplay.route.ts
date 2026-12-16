import { Router } from "express";
import { optionalAuth } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.js";
import { saveGameplay } from "./gameplay.controller.js";
import { saveGameplaySchema } from "./gameplay.validation.js";

const gameplayRouter = Router();

gameplayRouter.post("/save", validate(saveGameplaySchema), optionalAuth, saveGameplay);

export default gameplayRouter;
