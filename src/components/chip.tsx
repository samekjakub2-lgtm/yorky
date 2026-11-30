'use client';

import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

type ChipProps = {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};

/** Prepínacie „pill“ tlačidlo – dotykový cieľ min. 44 px, stav cez aria-pressed. */
export function Chip({ selected, disabled, onClick, children }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors active:opacity-80 disabled:opacity-50 ${
        selected
          ? 'bg-accent-soft text-accent ring-accent ring-1'
          : 'bg-surface text-foreground ring-1 ring-transparent'
      }`}>
      {selected ? <Check aria-hidden className="size-4" strokeWidth={2.6} /> : null}
      {children}
    </button>
  );
}

type Option<T extends string> = { value: T; label: string };

type SingleProps<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  /** Text voľby „neuvádzam“ (hodnota null). */
  noneLabel?: string;
  disabled?: boolean;
  onChange: (value: T | null) => void;
};

/** Skupina chipov s výberom najviac jednej hodnoty. */
export function SingleChipGroup<T extends string>({
  label,
  options,
  value,
  noneLabel,
  disabled,
  onChange,
}: SingleProps<T>) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-muted mb-2 text-sm">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip
            key={option.value}
            selected={value === option.value}
            disabled={disabled}
            onClick={() => onChange(option.value)}>
            {option.label}
          </Chip>
        ))}
        {noneLabel ? (
          <Chip selected={value === null} disabled={disabled} onClick={() => onChange(null)}>
            {noneLabel}
          </Chip>
        ) : null}
      </div>
    </fieldset>
  );
}

type MultiProps<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  value: readonly T[];
  disabled?: boolean;
  onChange: (value: T[]) => void;
};

/** Skupina chipov s výberom viacerých hodnôt (poradie podľa `options`). */
export function MultiChipGroup<T extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
}: MultiProps<T>) {
  const toggle = (item: T) => {
    const next = value.includes(item) ? value.filter((v) => v !== item) : [...value, item];
    onChange(options.map((o) => o.value).filter((v) => next.includes(v)));
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-muted mb-2 text-sm">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip
            key={option.value}
            selected={value.includes(option.value)}
            disabled={disabled}
            onClick={() => toggle(option.value)}>
            {option.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/** Malý neinteraktívny štítok (zobrazenie atribútov). */
export function Tag({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'onPhoto';
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
        tone === 'onPhoto'
          ? 'bg-black/35 text-white backdrop-blur-sm'
          : 'bg-surface text-foreground'
      }`}>
      {children}
    </span>
  );
}

/** Diskrétna zelená bodka „online“. Bez `label` je iba dekoratívna (text je vedľa nej). */
export function OnlineDot({ label, className = '' }: { label?: string; className?: string }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <span
      {...a11y}
      className={`inline-block size-2.5 rounded-full bg-emerald-400 ring-2 ring-black/30 ${className}`}
    />
  );
}
