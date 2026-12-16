import { z } from "zod";

export const saveGameplaySchema = z.object({
  body: z.object({
    name: z.string().trim().max(128).optional().nullable(),
    display_name: z.string().trim().max(128).optional().nullable(),
    game_id: z.string().trim().min(1).max(64).optional().nullable(),
    game: z.string().trim().min(1).max(64).optional().nullable(),
    samples: z
      .array(z.record(z.string(), z.unknown()))
      .min(1, "Cannot save empty gameplay"),
  }),
  query: z
    .looseObject({
      token: z.string().trim().min(1).optional(),
    })
    .optional(),
  params: z.looseObject({}).optional(),
});

export type SaveGameplayBody = z.infer<typeof saveGameplaySchema>["body"];
