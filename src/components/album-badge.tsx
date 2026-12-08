import { Lock } from 'lucide-react';

/**
 * Malý zámok pri mene – človek má súkromný album (detail ukáže zamknuté dlaždice).
 * Komponent bez textov: popis (aria-label) dodá volajúci z prekladov.
 */
export function AlbumBadge({ label, size = 'sm' }: { label: string; size?: 'sm' | 'md' }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-black/45 text-white ring-1 ring-white/50 backdrop-blur-sm ${
        size === 'sm' ? 'size-3.5' : 'size-5'
      }`}>
      <Lock aria-hidden className={size === 'sm' ? 'size-2' : 'size-3'} strokeWidth={3} />
    </span>
  );
}
