import type { ReactNode } from 'react';

/** Prázdny stav: ilustrácia, krátky nadpis, jedna veta a voliteľne akcia. */
export function EmptyState({
  illustration,
  title,
  body,
  action,
  className = '',
}: {
  illustration: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center gap-2 px-4 py-6 text-center ${className}`}>
      <div className="mb-2 w-40">{illustration}</div>
      <p className="text-lg font-bold">{title}</p>
      {body ? <p className="text-muted max-w-xs text-sm">{body}</p> : null}
      {action ? <div className="mt-3 w-full max-w-xs">{action}</div> : null}
    </div>
  );
}
