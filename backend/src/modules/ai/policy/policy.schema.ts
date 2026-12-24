import { z } from 'zod';

/** Shape we force the LLM to return and then validate before trusting it. */
export const policyAnswerSchema = z.object({
  answer: z.string(),
  sources: z
    .array(
      z.object({
        section: z.string().default('Policy'),
        page: z.number().int().nullable().optional(),
        evidence: z.string(),
      }),
    )
    .default([]),
});

export type PolicyAnswer = z.infer<typeof policyAnswerSchema>;
