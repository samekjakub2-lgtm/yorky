import type { ReactNode } from 'react';

/** Logo Yorky (symbol bez nápisu) na nočnej dlaždici – dekoratívne, názov nesie okolitý text. */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden className={`bg-night block size-14 overflow-hidden rounded-2xl ${className}`}>
      {/* Obyčajný <img>: next/image pridáva inline `style`, ktorý prísna CSP zablokuje. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/yorky-symbol.webp"
        width={256}
        height={256}
        alt=""
        decoding="async"
        className="size-full object-cover"
      />
    </span>
  );
}

/**
 * Úvodný pás s veľkým logom so žiarou na nočnom pozadí a tenkým dúhovým prúžkom hore.
 * `fadeTo` = trieda farby, do ktorej pás na spodku prechádza (pozadie stránky pod ním).
 */
export function BrandHero({
  fadeTo = 'to-night',
  children,
}: {
  fadeTo?: 'to-night' | 'to-background';
  children?: ReactNode;
}) {
  return (
    <div className="bg-night relative flex justify-center overflow-hidden pt-[max(2.25rem,env(safe-area-inset-top))]">
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(80%_70%_at_50%_38%,#2a1650_0%,transparent_70%)]"
      />
      <div aria-hidden className="bg-pride absolute inset-x-0 top-0 h-1" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/yorky-symbol-glow.webp"
        width={640}
        height={640}
        alt=""
        fetchPriority="high"
        className="relative h-auto w-[70%] max-w-[300px]"
      />
      <div
        aria-hidden
        className={`${fadeTo} absolute inset-x-0 bottom-0 h-12 bg-linear-to-b from-transparent`}
      />
      {children}
    </div>
  );
}
