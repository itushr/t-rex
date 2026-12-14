import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { createGuest, getMe, logout } from "./auth.controller.js";
import { createGuestSchema, getMeSchema, logoutSchema } from "./auth.validation.js";

const authRouter = Router();

authRouter.post("/guest", validate(createGuestSchema), createGuest);
authRouter.get("/me", validate(getMeSchema), requireAuth, getMe);
authRouter.post("/logout", validate(logoutSchema), logout);

export default authRouter;
