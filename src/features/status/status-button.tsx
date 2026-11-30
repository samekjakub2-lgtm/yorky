'use client';

import { MessageCircleMore } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useMyStatus } from '@/features/status/api';
import { useStatusLabel } from '@/features/status/status-label';
import { StatusSheet } from '@/features/status/status-sheet';

/** Tlačidlo „Práve teraz“ v hlavičke Okolia – ukáže aktívny status alebo vyzve na nastavenie. */
export function StatusButton() {
  const t = useTranslations('status');
  const status = useMyStatus();
  const label = useStatusLabel();
  const [open, setOpen] = useState(false);
  const text = status ? label(status.preset, status.text) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={text ? t('openActive', { status: text }) : t('open')}
        className={`flex min-h-11 max-w-full items-center gap-1.5 rounded-full px-3 text-xs font-bold ${
          text ? 'bg-accent-soft text-accent' : 'bg-surface'
        }`}>
        <MessageCircleMore aria-hidden className="size-4 shrink-0" />
        <span className="truncate">{text ?? t('short')}</span>
      </button>
      <StatusSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Sekcia na obrazovke Profil. */
export function StatusSection() {
  const t = useTranslations('status');
  const status = useMyStatus();
  const label = useStatusLabel();
  const [open, setOpen] = useState(false);
  const text = status ? label(status.preset, status.text) : null;

  return (
    <section aria-labelledby="status-title" className="flex flex-col gap-3">
      <h2 id="status-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-surface flex min-h-12 items-center gap-3 rounded-2xl px-4 py-3 text-left">
        <MessageCircleMore aria-hidden className="text-accent size-5 shrink-0" />
        <span className="flex-1 break-words">{text ?? t('empty')}</span>
        <span className="text-accent text-sm font-semibold">{text ? t('change') : t('set')}</span>
      </button>
      <StatusSheet open={open} onClose={() => setOpen(false)} />
    </section>
  );
}
