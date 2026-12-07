'use client';

import { useId } from 'react';

type SwitchProps = {
  label: string;
  /** Vysvetlivka pod popisom (napr. čo nastavenie robí alebo prečo je zamknuté). */
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  /** Malý štítok vedľa popisu (napr. „Prémium“). */
  badge?: string;
};

/** Moderný prepínač (`role="switch"`) s popisom; celý riadok je dotykový cieľ ≥ 44 px. */
export function Switch({ label, description, checked, disabled, onChange, badge }: SwitchProps) {
  const labelId = useId();
  const descriptionId = useId();
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 py-2">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span id={labelId} className="flex flex-wrap items-center gap-2 font-medium">
          {label}
          {badge ? (
            <span className="bg-brand text-on-brand rounded-full px-2 py-0.5 text-[0.65rem] font-bold tracking-wide uppercase">
              {badge}
            </span>
          ) : null}
        </span>
        {description ? (
          <span id={descriptionId} className="text-muted text-xs leading-snug">
            {description}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="group flex min-h-11 min-w-14 shrink-0 items-center justify-center rounded-full outline-none disabled:cursor-not-allowed disabled:opacity-50">
        <span
          aria-hidden
          className={`flex h-8 w-[3.25rem] items-center rounded-full p-1 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-[var(--accent)] ${
            checked ? 'bg-accent' : 'bg-black/15 dark:bg-white/20'
          }`}>
          <span
            className={`size-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${
              checked ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </span>
      </button>
    </div>
  );
}
