import { z } from '@/lib/zod';

/** Oba súhlasy pri registrácii sú povinné – server ich overí znova (aj DB v RPC). */
export const ConsentInputSchema = z.object({
  age_18: z.literal(true),
  sensitive_data: z.literal(true),
});

export type ConsentInput = z.infer<typeof ConsentInputSchema>;
