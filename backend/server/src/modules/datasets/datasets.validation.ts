import { z } from "zod";

export const extractDatasetSchema = z.object({
  body: z
    .object({
      game_id: z.string().trim().min(1).max(64).optional().nullable(),
      game: z.string().trim().min(1).max(64).optional().nullable(),
      csv: z.string().min(1).optional().nullable(),
      samples: z.array(z.record(z.string(), z.unknown())).optional().nullable(),
      selected_features: z.array(z.string().trim().min(1)).optional().nullable(),
      start_idx: z.number().int().min(0).optional().nullable(),
      end_idx: z.number().int().min(0).optional().nullable(),
    })
    .refine(
      (b) => Boolean((b.csv && b.csv.trim().length > 0) || (b.samples && b.samples.length > 0)),
      { message: "Dataset csv or non-empty samples is required" }
    ),
  query: z
    .looseObject({
      token: z.string().trim().min(1).optional(),
    })
    .optional(),
  params: z.looseObject({}).optional(),
});

export type ExtractDatasetBody = z.infer<typeof extractDatasetSchema>["body"];
