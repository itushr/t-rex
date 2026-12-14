import { z } from "zod";

export const createGuestSchema = z.object({
  body: z.unknown().optional(),
  query: z.looseObject({}).optional(),
  params: z.looseObject({}).optional(),
});

export const getMeSchema = z.object({
  body: z.unknown().optional(),
  query: z
    .looseObject({
      token: z.string().trim().min(1).optional(),
    })
    .optional(),
  params: z.looseObject({}).optional(),
});

export const logoutSchema = z.object({
  body: z.unknown().optional(),
  query: z.looseObject({}).optional(),
  params: z.looseObject({}).optional(),
});
