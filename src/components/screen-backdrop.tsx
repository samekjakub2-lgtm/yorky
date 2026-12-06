import type { ReactNode } from 'react';

/**
 * Tematické pozadie obrazovky – dekorácia za obsahom (fixed, `-z-10`, neklikateľná, skrytá
 * pre čítačky). Iba vložené SVG + CSS gradienty z `globals.css` (`.bd-screen-*`, farby `--bd-*`),
 * takže nič nesťahuje, neanimuje sa a svetlý/tmavý režim sa prepne sám.
 *
 * Pravidlá: žiadny atribút `style` (CSP), vzory s krytím do ~8 %, žiadne `filter`/`backdrop-filter`.
 * Pri `prefers-contrast: more` a `forced-colors` sa pozadie vypne (viď `globals.css`).
 */
export type BackdropVariant =
  | 'nearby'
  | 'swipe'
  | 'likes'
  | 'chats'
  | 'conversation'
  | 'profile'
  | 'person'
  | 'settings'
  | 'welcome';

/** Srdce 10 × 10 px (ľavý horný roh v 0,0). */
const HEART = 'M0 3C0-1 5-1 5 2C5-1 10-1 10 3C10 6 5 9 5 10C5 9 0 6 0 3Z';

/** Deterministické „náhodné“ rozmiestnenie – rovnaké na serveri aj pri každom načítaní. */
function scatter(seed: number, count: number, width: number, height: number) {
  let s = seed;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({
    x: Math.round(next() * width),
    y: Math.round(next() * height),
    scale: Math.round((0.7 + next() * 1.2) * 100) / 100,
    angle: Math.round((next() - 0.5) * 50),
    filled: next() < 0.25,
  }));
}

const HEARTS = scatter(7, 16, 340, 420);
const BUBBLES = scatter(31, 5, 300, 380);
const STARS = scatter(99, 14, 320, 320);
const PRIDE = ['#ff6b6b', '#ffa45c', '#ffd36b', '#6fd6a0', '#6aa8ff', '#b78cff'];

/** Celoplošný obdĺžnik vyplnený vzorom `id`. */
function Fill({ id, mask }: { id: string; mask?: string }) {
  return (
    <rect
      width="100%"
      height="100%"
      fill={`url(#${id})`}
      mask={mask ? `url(#${mask})` : undefined}
    />
  );
}

/** Maska, ktorá vzor zoslabí smerom dole (`fadeTo` = krytie na spodku). */
function FadeMask({ id, middle, bottom }: { id: string; middle: number; bottom: number }) {
  return (
    <>
      <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" />
        <stop offset="0.55" stopColor="#fff" stopOpacity={middle} />
        <stop offset="1" stopColor="#fff" stopOpacity={bottom} />
      </linearGradient>
      <mask id={id}>
        <rect width="100%" height="100%" fill={`url(#${id}-g)`} />
      </mask>
    </>
  );
}

function NearbyArt() {
  return (
    <>
      <defs>
        {/* Pootočená mriežka ulíc (nočné mesto zhora). */}
        <pattern
          id="bd-streets"
          width="28"
          height="28"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-14)">
          <path d="M0 0H28M0 0V28" className="bd-line" strokeWidth="1" />
          <path d="M14 0V28" className="bd-line-faint" strokeWidth="0.6" />
        </pattern>
        <FadeMask id="bd-streets-fade" middle={0.35} bottom={0.8} />
      </defs>
      <Fill id="bd-streets" mask="bd-streets-fade" />
      {/* Kruhy pásiem vzdialenosti, stred nad hornou hranou obsahu. */}
      <svg x="50%" y="0" overflow="visible">
        {[230, 420, 620, 840].map((r, i) => (
          <circle
            key={r}
            cx="0"
            cy="-30"
            r={r}
            fill="none"
            className="bd-ring"
            strokeOpacity={1 - i * 0.2}
            strokeWidth="1.2"
            strokeDasharray={i ? '4 5' : undefined}
          />
        ))}
      </svg>
    </>
  );
}

function SwipeArt() {
  return (
    <>
      <defs>
        <linearGradient id="bd-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="bd-stop-glow" stopOpacity="0.32" />
          <stop offset="1" className="bd-stop-glow" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Kužeľ reflektora zhora na kartu v strede. */}
      <svg x="50%" y="0" overflow="visible">
        <path d="M-34 0H34L250 640H-250Z" fill="url(#bd-cone)" />
      </svg>
      {/* Obrysy ďalších kariet pri okrajoch. */}
      {[
        { x: '0', y: '18%', a: -18, dx: -40 },
        { x: '100%', y: '12%', a: 16, dx: -60 },
        { x: '0', y: '64%', a: 12, dx: -46 },
        { x: '100%', y: '68%', a: -14, dx: -56 },
      ].map(({ x, y, a, dx }) => (
        <svg key={`${x}-${y}`} x={x} y={y} overflow="visible">
          <rect
            x={dx}
            y="0"
            width="100"
            height="138"
            rx="14"
            fill="none"
            className="bd-line"
            strokeWidth="1.2"
            transform={`rotate(${a} ${dx + 50} 69)`}
          />
        </svg>
      ))}
    </>
  );
}

function LikesArt() {
  return (
    <>
      <defs>
        <pattern id="bd-hearts" width="340" height="420" patternUnits="userSpaceOnUse">
          {HEARTS.map((h, i) => (
            <path
              key={i}
              d={HEART}
              transform={`translate(${h.x} ${h.y}) rotate(${h.angle}) scale(${h.scale})`}
              className={h.filled ? 'bd-heart-fill' : 'bd-line'}
              fill={h.filled ? undefined : 'none'}
              strokeWidth="1.1"
            />
          ))}
        </pattern>
      </defs>
      <Fill id="bd-hearts" />
    </>
  );
}

function ChatsArt() {
  return (
    <>
      <defs>
        <pattern id="bd-dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.9" className="bd-dot" />
        </pattern>
        <pattern id="bd-bubbles" width="300" height="380" patternUnits="userSpaceOnUse">
          {BUBBLES.map((b, i) => {
            const w = 30 + (b.scale - 0.7) * 30;
            const h = Math.round(w * 0.55);
            const tail = b.filled
              ? `M${b.x + 10} ${b.y + h}l-6 7v-7`
              : `M${b.x + w - 10} ${b.y + h}l6 7v-7`;
            return (
              <g key={i} className="bd-line" fill="none" strokeWidth="1.1">
                <rect x={b.x} y={b.y} width={w} height={h} rx="9" />
                <path d={tail} strokeLinejoin="round" />
              </g>
            );
          })}
        </pattern>
      </defs>
      <Fill id="bd-dots" />
      <Fill id="bd-bubbles" />
    </>
  );
}

function ConversationArt() {
  return (
    <>
      <defs>
        <pattern id="bd-dots-calm" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.7" className="bd-dot-faint" />
        </pattern>
      </defs>
      <Fill id="bd-dots-calm" />
    </>
  );
}

function ProfileArt({ arc }: { arc: boolean }) {
  return (
    <>
      <defs>
        <pattern id="bd-ruled" width="40" height="9" patternUnits="userSpaceOnUse">
          <path d="M0 8.5H40" className="bd-line-faint" />
        </pattern>
        <linearGradient id="bd-ruled-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <mask id="bd-ruled-fade">
          <rect width="100%" height="100%" fill="url(#bd-ruled-g)" />
        </mask>
      </defs>
      <Fill id="bd-ruled" mask="bd-ruled-fade" />
      {arc ? (
        // Šesť tenkých čiar dúhy v pravom hornom rohu – jediná „väčšia“ dúha v appke, stále iba
        // čiary. V rohu, aby nekrížila nadpis ani texty vľavo.
        <svg x="100%" y="0" overflow="visible">
          {PRIDE.map((color, i) => {
            const r = 96 + i * 3.5;
            return (
              <path
                key={color}
                d={`M${-r} 0A${r} ${r} 0 0 0 0 ${r}`}
                fill="none"
                stroke={color}
                strokeWidth="2"
                className="bd-pride"
              />
            );
          })}
        </svg>
      ) : null}
    </>
  );
}

function SettingsArt() {
  return (
    <>
      <defs>
        <pattern id="bd-notebook" width="40" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 9.5H40" className="bd-line-faint" />
        </pattern>
      </defs>
      <Fill id="bd-notebook" />
    </>
  );
}

function WelcomeArt() {
  return (
    <>
      <defs>
        <pattern id="bd-stars" width="320" height="320" patternUnits="userSpaceOnUse">
          {STARS.map((s, i) => (
            <circle
              key={i}
              cx={s.x}
              cy={s.y}
              r={Math.round(s.scale * 70) / 100}
              className="bd-star"
              fillOpacity={0.35 + (s.angle + 25) / 100}
            />
          ))}
        </pattern>
        <FadeMask id="bd-stars-fade" middle={0.5} bottom={0} />
      </defs>
      <Fill id="bd-stars" mask="bd-stars-fade" />
      {/* Tenká línia obzoru pri spodku obrazovky – iba od `md`, na mobile by krížila odkazy pod
          formulárom. */}
      <svg
        className="max-md:hidden"
        y="84%"
        width="100%"
        height="12%"
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        overflow="visible">
        <path
          d="M0 12Q50 0 100 12"
          fill="none"
          className="bd-ring"
          strokeWidth="1.4"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M0 16Q50 5 100 16"
          fill="none"
          className="bd-line"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </>
  );
}

const ART: Record<BackdropVariant, ReactNode> = {
  nearby: <NearbyArt />,
  swipe: <SwipeArt />,
  likes: <LikesArt />,
  chats: <ChatsArt />,
  conversation: <ConversationArt />,
  profile: <ProfileArt arc />,
  person: <ProfileArt arc={false} />,
  settings: <SettingsArt />,
  welcome: <WelcomeArt />,
};

/**
 * @param inApp v chránenej časti appky pozadie začína až za bočnou navigáciou (od `md`), aby
 *   bol stred motívu nad stredom obsahu; mimo appky (prihlásenie, onboarding) ide cez celú plochu.
 */
export function ScreenBackdrop({
  variant,
  inApp = true,
}: {
  variant: BackdropVariant;
  inApp?: boolean;
}) {
  return (
    <div
      aria-hidden
      data-backdrop={variant}
      className={`screen-backdrop bd-screen-${variant} pointer-events-none fixed inset-0 -z-10 overflow-hidden ${
        inApp ? 'md:left-20 lg:left-64' : ''
      }`}>
      <svg width="100%" height="100%" className="absolute inset-0" focusable="false">
        {ART[variant]}
      </svg>
    </div>
  );
}
