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

export const trainModelSchema = z.object({
  body: z.object({
    dataset_key: z.string().trim().min(1, "dataset_key is required").max(128),
    game_id: z.string().trim().min(1).max(64).optional().nullable(),
    game: z.string().trim().min(1).max(64).optional().nullable(),
    model_type: z.string().trim().min(1).max(64).default("decision_tree"),
    model_name: z.string().trim().max(128).optional().nullable(),
    gameplay_id: z.string().trim().min(1).max(64).optional().nullable(),
    max_depth: z.number().int().min(1).max(100).optional(),
    min_samples_leaf: z.number().int().min(1).max(1000).optional(),
    min_samples_split: z.number().int().min(2).max(1000).optional(),
  }),
  query: z
    .looseObject({
      token: z.string().trim().min(1).optional(),
    })
    .optional(),
  params: z.looseObject({}).optional(),
});

export type FetchModelUrlQuery = NonNullable<z.infer<typeof fetchModelUrlSchema>["query"]>;
export type TrainModelBody = z.infer<typeof trainModelSchema>["body"];
