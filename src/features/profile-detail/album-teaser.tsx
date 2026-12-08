'use client';

import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Upútavka na súkromný album: server vracia iba počet fotiek, ku ktorým ešte nemám prístup
 * (žiadne cesty ani URL) – rozmazaná plocha je čisto dekorácia, nie fotka.
 */
export function AlbumTeaser({
  count,
  onRequest,
  pending = false,
}: {
  count: number;
  onRequest?: () => void;
  pending?: boolean;
}) {
  const t = useTranslations('profileDetail.albumTeaser');
  if (count <= 0) return null;

  return (
    <section className="bg-surface relative overflow-hidden rounded-3xl">
      <div aria-hidden className="absolute inset-0 grid grid-cols-3 gap-1 p-1 opacity-70">
        <span className="bg-brand rounded-2xl blur-md" />
        <span className="rounded-2xl bg-violet-500/60 blur-md" />
        <span className="bg-accent rounded-2xl blur-md" />
      </div>
      <div className="relative flex flex-col items-start gap-3 bg-black/45 p-4 text-white backdrop-blur-sm">
        <span className="flex size-11 items-center justify-center rounded-full bg-white/15">
          <Lock aria-hidden className="size-5" />
        </span>
        <h2 className="text-lg leading-snug font-extrabold">{t('title', { count })}</h2>
        <p className="text-sm text-white/80">{t('body')}</p>
        {onRequest ? (
          <button
            type="button"
            disabled={pending}
            onClick={onRequest}
            className="bg-brand text-on-brand min-h-11 rounded-full px-5 text-sm font-bold disabled:opacity-50">
            {t('request')}
          </button>
        ) : null}
      </div>
    </section>
  );
}
