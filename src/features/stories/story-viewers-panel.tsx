'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { seededGradientClass } from '@/components/gradient-seed';
import { Photo } from '@/components/photo';
import { VerifiedBadge } from '@/components/verified-badge';
import { useSignedPhotoUrls } from '@/features/profile/api';

import { useStoryViewers } from '@/features/stories/api';

/** Zoznam ľudí, ktorí videli môj príbeh (vidí iba autor; inkognito diváci sa nezapisujú). */
export function StoryViewersPanel({ storyId, onClose }: { storyId: string; onClose: () => void }) {
  const t = useTranslations('stories');
  const tCommon = useTranslations('common');
  const tVerification = useTranslations('verification');
  const viewers = useStoryViewers(storyId);
  const photos = useSignedPhotoUrls(
    (viewers.data ?? []).flatMap((v) => (v.avatar_path ? [v.avatar_path] : [])),
  );

  return (
    <div className="bg-background text-foreground pointer-events-auto flex max-h-[60dvh] flex-col gap-2 rounded-3xl p-3">
      <h2 className="px-1 text-sm font-bold">
        {viewers.data ? t('viewersTitle', { count: viewers.data.length }) : t('viewersHeading')}
      </h2>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        {viewers.isPending ? (
          <p className="text-muted px-1 py-3 text-sm">{tCommon('loading')}</p>
        ) : viewers.isError ? (
          <div className="flex flex-col gap-2 py-2">
            <p className="px-1 text-sm">{t('viewersFailed')}</p>
            <Button variant="secondary" onClick={() => void viewers.refetch()}>
              {tCommon('retry')}
            </Button>
          </div>
        ) : viewers.data.length === 0 ? (
          <p className="text-muted px-1 py-3 text-sm">{t('viewersEmpty')}</p>
        ) : (
          <ul className="flex flex-col">
            {viewers.data.map((viewer) => {
              const url = viewer.avatar_path ? photos.data?.get(viewer.avatar_path) : undefined;
              return (
                <li key={viewer.user_id}>
                  <Link
                    href={`/discover/${viewer.user_id}`}
                    className="hover:bg-surface flex min-h-12 items-center gap-3 rounded-2xl px-1 py-1.5">
                    <span
                      className={`${seededGradientClass(viewer.user_id)} flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-white`}>
                      {url ? (
                        <Photo src={url} alt="" />
                      ) : (
                        viewer.display_name.trim().charAt(0).toUpperCase()
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {viewer.display_name}
                      {viewer.is_verified ? (
                        <VerifiedBadge
                          size="sm"
                          label={tVerification('badge')}
                          className="ml-1 inline-flex align-[-2px]"
                        />
                      ) : null}
                      {viewer.age !== null ? (
                        <span className="text-muted ml-2 font-normal">{viewer.age}</span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="text-muted px-1 text-xs">{t('viewersHint')}</p>
      <Button variant="secondary" onClick={onClose}>
        {tCommon('close')}
      </Button>
    </div>
  );
}
