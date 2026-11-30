import { X } from 'lucide-react';
import { useId } from 'react';

type NumberFieldProps = {
  label: string;
  /** Jednotka zobrazená v poli vpravo (napr. „kg“). */
  unit: string;
  /** Prístupný popis tlačidla na vymazanie hodnoty. */
  clearLabel: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  placeholder?: string;
  error?: string;
};

/** Nepovinné celé číslo s jednotkou a tlačidlom na vymazanie (mobile-first, ciele 44 px). */
export function NumberField({
  label,
  unit,
  clearLabel,
  value,
  onChange,
  min,
  max,
  placeholder,
  error,
}: NumberFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-muted text-sm font-medium">
        {label}
      </label>
      <div className="bg-surface flex min-h-12 items-center rounded-2xl pr-1 focus-within:ring-2 focus-within:ring-[var(--accent)]">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          step={1}
          min={min}
          max={max}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className="placeholder:text-muted min-h-12 w-full min-w-0 flex-1 bg-transparent pl-4 text-base outline-none"
        />
        <span aria-hidden className="text-muted px-2 text-base">
          {unit}
        </span>
        {value !== '' ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={clearLabel}
            className="text-muted flex size-11 shrink-0 items-center justify-center rounded-full">
            <X aria-hidden className="size-5" />
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
