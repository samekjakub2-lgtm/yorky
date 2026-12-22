'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { ChoicesStep } from '@/features/onboarding/choices-step';
import { LocationStep } from '@/features/onboarding/location-step';
import { PhotoStep } from '@/features/onboarding/photo-step';
import { ONBOARDING_STEPS, type OnboardingStep, stepAfter } from '@/features/onboarding/steps';
import type { Role } from '@/features/profile/attributes';

/** Sprievodca po registrácii: tri krátke kroky, každý sa dá preskočiť, koniec v Okolí. */
export function OnboardingStepsView({
  initialStep,
  initialRole,
}: {
  initialStep: OnboardingStep;
  initialRole: Role | null;
}) {
  const t = useTranslations('onboarding.steps');
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const position = ONBOARDING_STEPS.indexOf(step) + 1;

  // Po zmene kroku prejde zameranie na nový nadpis (čítačky obrazovky), nie na zmiznuté tlačidlo.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else headingRef.current?.focus();
  }, [step]);

  const next = () => {
    const following = stepAfter(step);
    if (following) setStep(following);
    else router.replace('/discover');
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="text-muted text-sm">
          {t('progress', { step: position, total: ONBOARDING_STEPS.length })}
        </p>
        <div aria-hidden className="flex gap-1.5">
          {ONBOARDING_STEPS.map((item, index) => (
            <span
              key={item}
              className={`h-1.5 flex-1 rounded-full ${
                index < position ? 'bg-brand' : 'bg-black/10 dark:bg-white/15'
              }`}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-3xl leading-tight font-extrabold tracking-tight outline-none">
          {t(`${step}.title`)}
        </h1>
        <p className="text-muted">{t(`${step}.body`)}</p>
      </div>
      {step === 'photo' ? <PhotoStep onNext={next} /> : null}
      {step === 'choices' ? <ChoicesStep initialRole={initialRole} onNext={next} /> : null}
      {step === 'location' ? <LocationStep onNext={next} /> : null}
    </>
  );
}
