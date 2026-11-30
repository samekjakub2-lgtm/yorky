import { seededGradient } from '@/components/gradient-seed';

/** Avatar s iniciálou na farebnom prechode (farba je stála pre daného človeka). */
export function Avatar({
  name,
  seed,
  size = 'md',
}: {
  name: string;
  /** Kľúč pre farbu, ideálne ID používateľa; bez neho sa použije meno. */
  seed?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      aria-hidden
      style={{ backgroundImage: seededGradient(seed ?? name) }}
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${
        size === 'sm' ? 'size-9 text-sm' : 'size-12 text-lg'
      }`}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
