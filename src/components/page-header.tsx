import type { ReactNode } from 'react';

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-4 pt-4 pb-2 md:pt-8 md:pb-4">
      <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight">{title}</h1>
      {children}
    </header>
  );
}
