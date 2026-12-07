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
  /**
   * Úzke pole do riadku troch vedľa seba (grid-cols-3): menší popis aj odsadenie a chyba sa
   * neukáže pod poľom (iba červený okraj) – súhrnnú hlášku zobrazí rodič pod celým riadkom.
   */
  compact?: boolean;
  /** ID súhrnnej chybovej hlášky rodiča (pri `compact`). */
  describedBy?: string;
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
  compact = false,
  describedBy,
}: NumberFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className={`text-muted font-medium ${compact ? 'truncate text-xs' : 'text-sm'}`}>
        {label}
      </label>
      <div
        className={`bg-surface flex min-h-12 items-center rounded-2xl focus-within:ring-2 focus-within:ring-[var(--accent)] ${
          compact ? 'pr-0' : 'pr-1'
        } ${error ? 'ring-2 ring-red-500' : ''}`}>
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
          aria-describedby={compact ? describedBy : error ? errorId : undefined}
          className={`placeholder:text-muted min-h-12 w-full min-w-0 flex-1 [appearance:textfield] bg-transparent text-base outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
            compact ? 'pl-3' : 'pl-4'
          }`}
        />
        <span aria-hidden className={`text-muted ${compact ? 'pr-0.5 text-sm' : 'px-2 text-base'}`}>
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
      {error && !compact ? (
        <p id={errorId} role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
