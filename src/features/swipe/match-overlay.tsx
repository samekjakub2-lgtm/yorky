'use client';

import { Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';

import { buttonClassName } from '@/components/button';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';

type Person = { id: string; name: string; photoUrl?: string };

function Portrait({ person, className }: { person: Person; className: string }) {
  return (
    <div
      className={`border-night size-32 overflow-hidden rounded-full border-4 shadow-xl ${className}`}>
      {person.photoUrl ? (
        <Photo src={person.photoUrl} alt="" />
      ) : (
        <div
          className={`${seededGradientClass(person.id)} flex size-full items-center justify-center text-4xl font-extrabold text-white/90`}>
          <span aria-hidden>{person.name.trim().charAt(0).toUpperCase()}</span>
        </div>
      )}
    </div>
  );
}

/** Dúhové konfety – statické SVG (bez animácie a bez atribútu style kvôli CSP). */
const CONFETTI = [
  { x: 8, y: 10, r: 20, c: '#ff6b6b' },
  { x: 22, y: 4, r: -30, c: '#ffd36b' },
  { x: 38, y: 12, r: 45, c: '#6aa8ff' },
  { x: 62, y: 6, r: -15, c: '#6fd6a0' },
  { x: 78, y: 13, r: 60, c: '#b78cff' },
  { x: 92, y: 5, r: -40, c: '#ffa45c' },
  { x: 5, y: 30, r: 70, c: '#6fd6a0' },
  { x: 95, y: 28, r: 15, c: '#ff6b6b' },
  { x: 10, y: 74, r: -50, c: '#b78cff' },
  { x: 90, y: 70, r: 35, c: '#ffd36b' },
  { x: 20, y: 92, r: 10, c: '#ffa45c' },
  { x: 48, y: 96, r: -25, c: '#ff6b6b' },
  { x: 74, y: 90, r: 50, c: '#6aa8ff' },
] as const;

function Confetti() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 size-full opacity-80">
      {CONFETTI.map(({ x, y, r, c }) => (
        <rect
          key={`${x}-${y}`}
          x={x - 1.2}
          y={y - 0.5}
          width="2.4"
          height="1"
          rx="0.4"
          fill={c}
          transform={`rotate(${r} ${x} ${y})`}
        />
      ))}
    </svg>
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
      className="bg-night/95 fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 px-6 pt-[env(safe-area-inset-top)] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-white backdrop-blur-md">
      <Confetti />
      <div className="relative flex items-center">
        <Portrait person={me} className="-rotate-6" />
        <span className="bg-brand z-10 -mx-5 flex size-14 items-center justify-center rounded-full shadow-lg">
          <Heart aria-hidden className="size-7 fill-white text-white" />
        </span>
        <Portrait person={them} className="rotate-6" />
      </div>
      <div className="relative flex flex-col items-center gap-2 text-center">
        <h2
          id="match-title"
          aria-live="assertive"
          className="bg-gradient-to-r from-[#ef5f63] to-[#ffc29a] bg-clip-text text-4xl font-extrabold tracking-tight text-transparent">
          {t('title')}
        </h2>
        <p className="max-w-xs text-white/80">{t('body', { name: them.name })}</p>
      </div>
      <div className="relative flex w-full max-w-xs flex-col gap-2">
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
