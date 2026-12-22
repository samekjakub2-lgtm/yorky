/** Kroky sprievodcu po registrácii; každý sa dá preskočiť. */
export const ONBOARDING_STEPS = ['photo', 'choices', 'location'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** Prvý nedokončený krok (aj po obnovení stránky); null = všetko hotové. */
export function firstUnfinishedStep(done: Record<OnboardingStep, boolean>): OnboardingStep | null {
  return ONBOARDING_STEPS.find((step) => !done[step]) ?? null;
}

/** Ďalší krok v poradí; null = koniec sprievodcu. */
export function stepAfter(step: OnboardingStep): OnboardingStep | null {
  return ONBOARDING_STEPS[ONBOARDING_STEPS.indexOf(step) + 1] ?? null;
}
