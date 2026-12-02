import { useId } from 'react';

/*
 * Vlastné ilustrácie Yorky ako inline SVG: ostré na každom displeji, pár kB, fungujú offline
 * a nič sa nenačítava z cudzích serverov. Sú čisto dekoratívne (aria-hidden), bez textu.
 */

type IllustrationProps = { className?: string };

/** Okná pre siluetu mesta – pevne dané (nie náhodné), aby sa server a klient zhodli. */
const BUILDINGS = [
  { x: 0, y: 120, w: 46, h: 90 },
  { x: 50, y: 96, w: 40, h: 114 },
  { x: 94, y: 130, w: 52, h: 80 },
  { x: 150, y: 104, w: 44, h: 106 },
  { x: 198, y: 124, w: 52, h: 86 },
] as const;

const WINDOW_COLORS = ['#fde7d2', '#fde7d2', '#ef5f63', '#f7a88a'] as const;

function cityWindows() {
  const out: { x: number; y: number; fill: string }[] = [];
  let n = 7;
  for (const b of BUILDINGS) {
    for (let y = b.y + 10; y < b.y + b.h - 6; y += 13) {
      for (let x = b.x + 6; x < b.x + b.w - 8; x += 11) {
        n = (n * 16807) % 2147483647;
        const r = n / 2147483647;
        if (r > 0.45) out.push({ x, y, fill: WINDOW_COLORS[Math.floor(r * 10) % 4] });
      }
    }
  }
  return out;
}

const WINDOWS = cityWindows();

/** Nočné mesto so svietiacimi oknami – úvodná obrazovka (prihlásenie, onboarding). */
export function CityIllustration({ className = '' }: IllustrationProps) {
  const id = useId();
  return (
    <svg
      aria-hidden
      viewBox="0 0 250 210"
      preserveAspectRatio="xMidYMax slice"
      className={`block ${className}`}>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0820" />
          <stop offset="0.55" stopColor="#3a1d5c" />
          <stop offset="1" stopColor="#f7a88a" />
        </linearGradient>
      </defs>
      <rect width="250" height="210" fill={`url(#${id}-sky)`} />
      <circle cx="188" cy="58" r="16" fill="#fde7d2" opacity="0.9" />
      <circle cx="194" cy="53" r="14" fill="#24154a" />
      <circle cx="40" cy="40" r="1.2" fill="#fde7d2" />
      <circle cx="90" cy="24" r="1" fill="#fde7d2" />
      <circle cx="140" cy="48" r="1.4" fill="#fde7d2" />
      <circle cx="226" cy="30" r="1" fill="#fde7d2" />
      <path d="M0 150 Q40 120 80 140 T160 128 T250 138 V210 H0Z" fill="#2a1a52" opacity="0.6" />
      {BUILDINGS.map((b) => (
        <g key={b.x}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#170f35" />
          <rect x={b.x} y={b.y} width={b.w} height="3" fill="#2f2160" />
        </g>
      ))}
      {WINDOWS.map((w) => (
        <rect key={`${w.x}-${w.y}`} x={w.x} y={w.y} width="6" height="7" rx="1" fill={w.fill} />
      ))}
    </svg>
  );
}

/** Mapka s rozmazanou polohou v štvorčeku – vysvetľuje, že presnú polohu nikto nedostane. */
export function PrivacyMapIllustration({ className = '' }: IllustrationProps) {
  const id = useId();
  const lines = Array.from({ length: 11 }, (_, i) => i);
  return (
    <svg aria-hidden viewBox="0 0 220 170" className={`block ${className}`}>
      <defs>
        <clipPath id={`${id}-c`}>
          <rect width="220" height="170" rx="20" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-c)`}>
        <rect width="220" height="170" className="fill-accent-soft" />
        {lines.map((i) => (
          <path
            key={i}
            d={`M${i * 22} 0V170M0 ${i * 17}H220`}
            className="stroke-accent"
            strokeOpacity="0.12"
          />
        ))}
        <path
          d="M0 120 C50 100 80 140 130 110 S200 70 220 80"
          stroke="#f7a88a"
          strokeOpacity="0.35"
          strokeWidth="10"
          fill="none"
        />
        <path
          d="M60 0 C70 60 40 100 70 170"
          stroke="#ffc29a"
          strokeOpacity="0.4"
          strokeWidth="7"
          fill="none"
        />
      </g>
      <circle cx="110" cy="85" r="64" className="fill-accent" opacity="0.06" />
      <circle cx="110" cy="85" r="46" className="fill-accent" opacity="0.11" />
      <circle cx="110" cy="85" r="28" className="fill-accent" opacity="0.16" />
      <rect
        x="92"
        y="67"
        width="36"
        height="36"
        rx="8"
        className="fill-accent stroke-accent"
        fillOpacity="0.2"
        strokeDasharray="4 3"
      />
      <circle cx="110" cy="85" r="7" className="fill-accent" stroke="#fff" strokeWidth="3" />
    </svg>
  );
}

/** Dve srdiečka – prázdne lajky / matche. */
export function HeartsIllustration({ className = '' }: IllustrationProps) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 160 120" className={`block ${className}`}>
      <defs>
        <linearGradient id={`${id}-h`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ef5f63" />
          <stop offset="1" stopColor="#f7a88a" />
        </linearGradient>
      </defs>
      <ellipse cx="80" cy="110" rx="52" ry="6" className="fill-surface" />
      <path
        transform="translate(30 22) rotate(-12 30 30)"
        d="M30 54 8 32C-4 20 6 2 20 6c5 1 8 4 10 8 2-4 5-7 10-8 14-4 24 14 12 26Z"
        fill="#ffe1d6"
      />
      <g transform="translate(68 14) rotate(10 30 30)">
        <path
          d="M32 66 6 40C-8 26 4 2 22 6c5 1 8 4 10 9 2-5 5-8 10-9 18-4 30 20 16 34Z"
          fill={`url(#${id}-h)`}
        />
        <path
          d="M14 14c4-3 9-3 12 0"
          stroke="#fff"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.7"
        />
      </g>
      <circle cx="34" cy="20" r="3" fill="#f7a88a" />
      <circle cx="140" cy="40" r="2.5" fill="#ef5f63" />
      <path d="M128 14v8M124 18h8" stroke="#ffc29a" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Dve bubliny – prázdne správy. */
export function ChatIllustration({ className = '' }: IllustrationProps) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 160 120" className={`block ${className}`}>
      <defs>
        <linearGradient id={`${id}-b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ef5f63" />
          <stop offset="1" stopColor="#f7a88a" />
        </linearGradient>
      </defs>
      <ellipse cx="80" cy="110" rx="52" ry="6" className="fill-surface" />
      <path
        d="M22 20h70a14 14 0 0 1 14 14v22a14 14 0 0 1-14 14H44l-16 12V70h-6a14 14 0 0 1-14-14V34a14 14 0 0 1 14-14Z"
        fill="#ffe1d6"
      />
      <path
        d="M70 44h68a12 12 0 0 1 12 12v22a12 12 0 0 1-12 12h-4v12l-14-12H70a12 12 0 0 1-12-12V56a12 12 0 0 1 12-12Z"
        fill={`url(#${id}-b)`}
      />
      <circle cx="88" cy="67" r="4" fill="#fff" />
      <circle cx="104" cy="67" r="4" fill="#fff" />
      <circle cx="120" cy="67" r="4" fill="#fff" />
    </svg>
  );
}

/** Pokojná ulica s lampou – nikto v okolí. */
export function QuietStreetIllustration({ className = '' }: IllustrationProps) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 160 120" className={`block ${className}`}>
      <defs>
        <radialGradient id={`${id}-l`}>
          <stop offset="0" stopColor="#ffc29a" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffc29a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="110" rx="62" ry="6" className="fill-surface" />
      <rect x="20" y="46" width="34" height="62" rx="3" fill="#ffe1d6" />
      <rect x="106" y="30" width="38" height="78" rx="3" fill="#ffe1d6" />
      {[56, 70, 84].map((y) => (
        <g key={y}>
          <rect x="27" y={y} width="7" height="8" rx="1" fill="#fff" />
          <rect x="40" y={y} width="7" height="8" rx="1" fill="#fff" />
        </g>
      ))}
      {[40, 54, 68, 82].map((y) => (
        <g key={y}>
          <rect x="114" y={y} width="7" height="8" rx="1" fill={y === 54 ? '#f7a88a' : '#fff'} />
          <rect x="128" y={y} width="7" height="8" rx="1" fill="#fff" />
        </g>
      ))}
      <circle cx="80" cy="34" r="26" fill={`url(#${id}-l)`} />
      <rect x="78" y="34" width="4" height="74" rx="2" className="fill-accent" />
      <path d="M72 34h16l-3-8h-10Z" className="fill-accent" />
      <circle cx="80" cy="36" r="4" fill="#ffc29a" />
    </svg>
  );
}
