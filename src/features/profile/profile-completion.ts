/**
 * Dokončenie profilu v percentách a jeden najbližší krok. Počíta sa iba v prehliadači majiteľa,
 * nikam sa neukladá a nikto iný ho nevidí.
 */
export const COMPLETION_STEPS = ['photo', 'looking_for', 'location', 'bio', 'prompt'] as const;
export type CompletionStep = (typeof COMPLETION_STEPS)[number];

/** Meno a vek má každý už od vytvorenia profilu. */
const BASE_PERCENT = 20;
const WEIGHTS: Record<CompletionStep, number> = {
  photo: 25,
  looking_for: 15,
  location: 15,
  bio: 15,
  prompt: 10,
};

export function profileCompletion(done: Record<CompletionStep, boolean>): {
  percent: number;
  next: CompletionStep | null;
} {
  const percent = COMPLETION_STEPS.reduce(
    (sum, step) => sum + (done[step] ? WEIGHTS[step] : 0),
    BASE_PERCENT,
  );
  return { percent, next: COMPLETION_STEPS.find((step) => !done[step]) ?? null };
}
