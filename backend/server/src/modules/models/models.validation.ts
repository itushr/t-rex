import { z } from "zod";

export const fetchModelUrlSchema = z.object({
  body: z.unknown().optional(),
  query: z
    .looseObject({
      id: z.string().trim().min(1).max(64).optional(),
      file_id: z.string().trim().min(1).max(64).optional(),
      model_id: z.string().trim().min(1).max(64).optional(),
      token: z.string().trim().min(1).optional(),
    })
    .refine((q) => Boolean(q.id || q.file_id || q.model_id), {
      message: "Model id is required",
    }),
  params: z.looseObject({}).optional(),
});

export type FetchModelUrlQuery = NonNullable<z.infer<typeof fetchModelUrlSchema>["query"]>;
