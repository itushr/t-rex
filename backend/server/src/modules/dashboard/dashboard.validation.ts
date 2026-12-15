import { z } from "zod";

export const listFilesSchema = z.object({
  body: z.unknown().optional(),
  query: z
    .looseObject({
      cursor: z.string().trim().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      type: z.enum(["model", "gameplay", "playback"]).optional(),
      token: z.string().trim().min(1).optional(),
    })
    .optional(),
  params: z.looseObject({}).optional(),
});

export type ListFilesQuery = NonNullable<z.infer<typeof listFilesSchema>["query"]>;
