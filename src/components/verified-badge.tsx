import { Check } from 'lucide-react';

/**
 * Odznak „Overený profil“ – fajka v značkovom prechode v kruhu. Komponent bez textov: popis (aria-label)
 * dodá volajúci z prekladov.
 */
export function VerifiedBadge({
  label,
  size = 'md',
  className = '',
}: {
  label: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizes = { sm: 'size-3.5', md: 'size-5', lg: 'size-7' } as const;
  const icons = { sm: 'size-2.5', md: 'size-3.5', lg: 'size-5' } as const;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`bg-brand text-on-brand inline-flex shrink-0 items-center justify-center rounded-full ring-2 ring-white/80 ${sizes[size]} ${className}`}>
      <Check aria-hidden className={icons[size]} strokeWidth={3.5} />
    </span>
  );
}
