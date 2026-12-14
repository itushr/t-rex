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
      ok: true,
      user_id: user.id,
      type: user.type,
      name: user.name,
      email: user.email,
    });
  } catch (err) {
    console.error("Failed to create guest session:", err);
    res.status(500).json({ detail: "Database error creating guest session" });
  }
};

export const getMe: RequestHandler = async (req, res) => {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ detail: "Authentication session required" });
    return;
  }

  let user;
  try {
    const existing = await prisma.users.findUnique({ where: { id: userId } });
    if (!existing) {
      clearSessionCookie(res, req);
      res.status(401).json({ detail: "Session user not found" });
      return;
    }

    user = await prisma.users.update({
      where: { id: userId },
      data: { last_active: new Date() },
    });
  } catch (err) {
    console.error("Failed to update user last_active:", err);
    res.status(500).json({ detail: "Database error checking session" });
    return;
  }

  const refreshedToken = createGuestToken(user.id);
  setSessionCookie(res, req, refreshedToken);

  res.status(200).json({
    ok: true,
    user_id: user.id,
    type: user.type,
    name: user.name,
    email: user.email,
  });
};

export const logout: RequestHandler = (req, res) => {
  clearSessionCookie(res, req);
  res.status(200).json({ ok: true });
};
