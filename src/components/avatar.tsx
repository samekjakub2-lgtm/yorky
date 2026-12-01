import { seededGradient } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';

/**
 * Avatar: profilová fotka (podpísané URL), inak iniciála na farebnom prechode
 * (farba je stála pre daného človeka). Dekoratívny – meno je vždy vedľa v texte.
 */
export function Avatar({
  name,
  seed,
  size = 'md',
  photoUrl,
}: {
  name: string;
  /** Kľúč pre farbu, ideálne ID používateľa; bez neho sa použije meno. */
  seed?: string;
  size?: 'sm' | 'md';
  /** Podpísané URL hlavnej fotky (krátka platnosť); bez neho iniciála. */
  photoUrl?: string;
}) {
  return (
    <span
      aria-hidden
      style={{ backgroundImage: seededGradient(seed ?? name) }}
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white ${
        size === 'sm' ? 'size-9 text-sm' : 'size-12 text-lg'
      }`}>
      {photoUrl ? <Photo src={photoUrl} alt="" /> : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
