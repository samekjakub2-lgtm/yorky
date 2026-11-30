import Link from 'next/link';
import type { ReactNode } from 'react';

/** Spoločné stavebné prvky panelu (bez dátovej logiky). */

export function AdminHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 pt-2 pb-4">
      <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight">{title}</h1>
      {children}
    </header>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`bg-surface rounded-2xl p-4 ${className}`}>{children}</section>;
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'danger' | 'accent';
}) {
  const tones = {
    neutral: 'bg-background text-foreground',
    danger: 'bg-red-600 text-white',
    accent: 'bg-accent-soft text-foreground',
  } as const;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Pager({
  basePath,
  page,
  hasMore,
  params = {},
  labels,
}: {
  basePath: string;
  page: number;
  hasMore: boolean;
  params?: Record<string, string>;
  labels: { prev: string; next: string; page: string };
}) {
  const href = (p: number) => `${basePath}?${new URLSearchParams({ ...params, page: String(p) })}`;
  if (page === 1 && !hasMore) return null;
  return (
    <nav className="flex items-center justify-between gap-3 pt-4 text-sm">
      {page > 1 ? (
        <Link
          href={href(page - 1)}
          className="bg-surface flex min-h-11 items-center rounded-xl px-4">
          {labels.prev}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted">{labels.page}</span>
      {hasMore ? (
        <Link
          href={href(page + 1)}
          className="bg-surface flex min-h-11 items-center rounded-xl px-4">
          {labels.next}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Riadok „popis: hodnota“ v detaile. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="text-muted text-sm sm:w-40 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
