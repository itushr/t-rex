import type { RequestHandler } from "express";
import { prisma } from "../../config/database.js";
import { createGuestToken } from "../../lib/jwt.js";
import { clearSessionCookie, setSessionCookie } from "../../utils/cookies.js";
import { generateGuestUserId } from "../../utils/id.js";

export const createGuest: RequestHandler = async (req, res) => {
  try {
    const now = new Date();
    const user = await prisma.users.create({
      data: {
        id: generateGuestUserId(),
        type: "guest",
        name: null,
        email: null,
        password: null,
        created_at: now,
        last_active: now,
      },
    });

    const token = createGuestToken(user.id);
    setSessionCookie(res, req, token);

    res.status(200).json({
      user_id: user.id,
      type: user.type,
      name: user.name,
      email: user.email,
      last_active: user.last_active,
      token,
    });
  } catch (err) {
    console.error("error @module/auth/createGuest:", err);
    res.status(500).json({ detail: "Internal server error" });
  }
};

export const getMe: RequestHandler = async (req, res) => {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ detail: "Unauthenticated" });
    return;
  }

  let user;
  try {
    user = await prisma.users.update({
      where: { id: userId },
      data: { last_active: new Date() },
    });
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "P2025") {
      clearSessionCookie(res, req);
      res.status(401).json({ detail: "Unauthenticated" });
      return;
    }
    console.error("error @module/auth/getme:", err);
    res.status(500).json({ detail: "Internal server error" });
    return;
  }

  const refreshedToken = createGuestToken(user.id);
  setSessionCookie(res, req, refreshedToken);

  res.status(200).json({
    id: user.id,
    type: user.type,
    name: user.name,
    email: user.email,
    last_active: user.last_active,
    token: refreshedToken,
  });
};

export const logout: RequestHandler = (req, res) => {
  clearSessionCookie(res, req);
  res.status(200).json({ detail: "Logout successful" });
};
