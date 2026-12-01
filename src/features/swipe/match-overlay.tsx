'use client';

import { Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';

import { buttonClassName } from '@/components/button';
import { seededGradient } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';

type Person = { id: string; name: string; photoUrl?: string };

function Portrait({ person, className }: { person: Person; className: string }) {
  return (
    <div
      className={`size-32 overflow-hidden rounded-full border-4 border-[#120d16] shadow-xl ${className}`}>
      {person.photoUrl ? (
        <Photo src={person.photoUrl} alt="" />
      ) : (
        <div
          style={{ backgroundImage: seededGradient(person.id) }}
          className="flex size-full items-center justify-center text-4xl font-extrabold text-white/90">
          <span aria-hidden>{person.name.trim().charAt(0).toUpperCase()}</span>
        </div>
      )}
    </div>
  );
}

/** Plnoobrazovkové „Máte match!“ s fotkami oboch a dvoma akciami. */
export function MatchOverlay({
  me,
  them,
  messaging,
  onMessage,
  onContinue,
}: {
  me: Person;
  them: Person;
  messaging: boolean;
  onMessage: () => void;
  onContinue: () => void;
}) {
  const t = useTranslations('swipe.match');
  const firstButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onContinue();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onContinue]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-title"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-[#120d16]/95 px-6 pt-[env(safe-area-inset-top)] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-white backdrop-blur-md">
      <div className="flex items-center">
        <Portrait person={me} className="-rotate-6" />
        <span className="bg-brand z-10 -mx-5 flex size-14 items-center justify-center rounded-full shadow-lg">
          <Heart aria-hidden className="size-7 fill-white text-white" />
        </span>
        <Portrait person={them} className="rotate-6" />
      </div>
      <div className="flex flex-col items-center gap-2 text-center">
        <h2
          id="match-title"
          aria-live="assertive"
          className="from-accent to-accent-2 bg-gradient-to-r bg-clip-text text-4xl font-extrabold tracking-tight text-transparent">
          {t('title')}
        </h2>
        <p className="max-w-xs text-white/80">{t('body', { name: them.name })}</p>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-2">
        <button
          ref={firstButton}
          type="button"
          disabled={messaging}
          aria-busy={messaging}
          onClick={onMessage}
          className={buttonClassName()}>
          {t('message')}
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="min-h-12 rounded-2xl bg-white/10 px-6 text-sm font-semibold">
          {t('continue')}
        </button>
      </div>
    </div>
  );
}
