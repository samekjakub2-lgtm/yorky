'use client';

import { Flag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { type ReportReason, REPORT_REASONS, useReportUser } from '@/features/safety/api';

/** Pri albume dáva zmysel hlavne obsah – nelegálny obsah je prvý. */
const ALBUM_REASONS: readonly ReportReason[] = [
  'illegal_content',
  'underage',
  ...REPORT_REASONS.filter((reason) => reason !== 'illegal_content' && reason !== 'underage'),
];

/**
 * Nahlásenie súkromného albumu, ktorý používateľ vidí (karta v chate, odomknutý album
 * v profile). Nahlásenie nesie ID albumu; server overí, že album patrí nahlásenému
 * a nahlasujúci k nemu mal prístup. Pri viacerých albumoch sa najprv vyberie album.
 */
export function ReportAlbumButton({
  ownerId,
  albums,
  tone = 'surface',
}: {
  ownerId: string;
  albums: readonly { id: string; title: string }[];
  /** `dark` = na čiernom pozadí prehliadača fotiek. */
  tone?: 'surface' | 'dark';
}) {
  const t = useTranslations('albums.report');
  const tReasons = useTranslations('safety.reasons');
  const tCommon = useTranslations('common');
  const report = useReportUser();
  const [step, setStep] = useState<'closed' | 'album' | 'reason'>('closed');
  const [albumId, setAlbumId] = useState<string | null>(null);

  if (albums.length === 0) return null;

  const dark = tone === 'dark';
  const panel = dark ? 'bg-neutral-900 text-white' : 'bg-background';
  const option = `flex min-h-11 w-full items-center rounded-xl px-4 text-left text-sm font-semibold disabled:opacity-50 ${
    dark ? 'bg-white/10' : 'bg-surface'
  }`;

  const start = () => {
    report.reset();
    const only = albums.length === 1 ? albums[0] : undefined;
    setAlbumId(only ? only.id : null);
    setStep(only ? 'reason' : 'album');
  };

  const submit = (reason: ReportReason) => {
    if (!albumId) return;
    report.mutate({ reportedId: ownerId, reason, albumId }, { onSuccess: () => setStep('closed') });
  };

  if (step === 'closed') {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={start}
          className={`flex min-h-11 items-center gap-2 self-start rounded-full px-3 text-sm font-semibold ${
            dark ? 'text-white/80' : 'text-muted'
          }`}>
          <Flag aria-hidden className="size-4" />
          {t('action')}
        </button>
        {report.isSuccess ? (
          <p role="status" className={`text-sm ${dark ? 'text-white/80' : 'text-muted'}`}>
            {t('done')}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 rounded-2xl p-3 ${panel}`}>
      <p className="px-1 text-sm font-bold">{step === 'album' ? t('chooseAlbum') : t('title')}</p>
      {step === 'album'
        ? albums.map((album) => (
            <button
              key={album.id}
              type="button"
              className={option}
              onClick={() => {
                setAlbumId(album.id);
                setStep('reason');
              }}>
              <span className="truncate">{album.title}</span>
            </button>
          ))
        : ALBUM_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              className={option}
              disabled={report.isPending}
              onClick={() => submit(reason)}>
              {tReasons(reason)}
            </button>
          ))}
      {report.isError ? (
        <p role="alert" className="px-1 text-sm text-red-500">
          {t('failed')}
        </p>
      ) : null}
      <button type="button" className={option} onClick={() => setStep('closed')}>
        {tCommon('cancel')}
      </button>
    </div>
  );
}
