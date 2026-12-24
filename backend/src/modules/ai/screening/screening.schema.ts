import { z } from 'zod';

export const screeningResultSchema = z.object({
  candidateName: z.string().optional(),
  requirements: z.array(
    z.object({
      requirement: z.string(),
      supported: z.boolean(),
      evidence: z.string().nullable().optional(),
      sourcePage: z.number().int().nullable().optional(),
    }),
  ),
});

export type ScreeningResult = z.infer<typeof screeningResultSchema>;
