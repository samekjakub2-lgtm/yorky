'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import {
  banAndWipeUser,
  banUser,
  clearStatus,
  decideReport,
  deleteAlbum,
  deleteAlbumPhoto,
  deletePhoto,
  deleteStory,
  revokePremium,
  revokeVerification,
  unbanUser,
} from '@/features/admin/actions';
import type { ActionError } from '@/lib/action-result';

export type ModerationKind =
  | 'dismiss'
  | 'resolve'
  | 'deletePhoto'
  | 'deleteStory'
  | 'deleteAlbumPhoto'
  | 'deleteAlbum'
  | 'clearStatus'
  | 'ban'
  | 'wipe'
  | 'unban'
  | 'revokePremium'
  | 'revokeVerification';

type Target = {
  userId?: string;
  reportId?: string;
  photoId?: string;
  storyId?: string;
  albumId?: string;
};

const LABELS = {
  dismiss: { label: 'dismiss', hint: 'dismissHint', variant: 'secondary' },
  resolve: { label: 'resolve', hint: 'resolveHint', variant: 'secondary' },
  deletePhoto: { label: 'deletePhoto', hint: 'deletePhotoHint', variant: 'secondary' },
  deleteStory: { label: 'deleteStory', hint: 'deleteStoryHint', variant: 'secondary' },
  deleteAlbumPhoto: {
    label: 'deleteAlbumPhoto',
    hint: 'deleteAlbumPhotoHint',
    variant: 'secondary',
  },
  deleteAlbum: { label: 'deleteAlbum', hint: 'deleteAlbumHint', variant: 'danger' },
  clearStatus: { label: 'clearStatus', hint: 'clearStatusHint', variant: 'secondary' },
  ban: { label: 'ban', hint: 'banHint', variant: 'danger' },
  wipe: { label: 'wipe', hint: 'wipeHint', variant: 'danger' },
  unban: { label: 'unban', hint: 'unbanHint', variant: 'secondary' },
  revokePremium: { label: 'revokePremium', hint: 'revokeHint', variant: 'secondary' },
  revokeVerification: {
    label: 'revokeVerification',
    hint: 'revokeVerificationHint',
    variant: 'secondary',
  },
} as const;

type Outcome =
  { ok: true; message: 'done' | 'wipeDone' | 'wipeFailed' } | { ok: false; error: ActionError };

async function run(kind: ModerationKind, target: Target, reason: string): Promise<Outcome> {
  const { userId, reportId, photoId, storyId, albumId } = target;
  switch (kind) {
    case 'dismiss':
    case 'resolve': {
      const r = await decideReport({
        reportId,
        status: kind === 'dismiss' ? 'dismissed' : 'resolved',
        note: reason,
      });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'deletePhoto': {
      const r = await deletePhoto({ photoId, reportId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'deleteStory': {
      const r = await deleteStory({ storyId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'deleteAlbumPhoto': {
      const r = await deleteAlbumPhoto({ photoId, reportId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'deleteAlbum': {
      const r = await deleteAlbum({ albumId, reportId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'clearStatus': {
      const r = await clearStatus({ userId, reportId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'ban': {
      const r = await banUser({ userId, reportId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'wipe': {
      const r = await banAndWipeUser({ userId, reportId, reason });
      if (!r.ok) return r;
      return { ok: true, message: r.data.dataDeleted ? 'wipeDone' : 'wipeFailed' };
    }
    case 'unban': {
      const r = await unbanUser({ userId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'revokePremium': {
      const r = await revokePremium({ userId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
    case 'revokeVerification': {
      const r = await revokeVerification({ userId, reason });
      return r.ok ? { ok: true, message: 'done' } : r;
    }
  }
}

/**
 * Tlačidlo moderačnej akcie: po kliknutí sa rozbalí povinný dôvod a potvrdenie
 * (žiadne hover ani modálne okno – funguje rovnako na mobile aj desktope).
 */
export function ModerationAction({
  kind,
  target,
  afterSuccess,
  onDone,
  compact = false,
}: {
  kind: ModerationKind;
  target: Target;
  /** Kam ísť po úspechu (napr. po zmazaní účtu už detail neexistuje). */
  afterSuccess?: string;
  /** Po úspechu namiesto obnovenia stránky (dáta v pamäti klienta, napr. albumy). */
  onDone?: () => void;
  compact?: boolean;
}) {
  const t = useTranslations('admin.actions');
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const config = LABELS[kind];

  function confirm() {
    setError(undefined);
    startTransition(async () => {
      const result = await run(kind, target, reason);
      if (!result.ok) {
        setError(t(`errors.${result.error}`));
        return;
      }
      setMessage(t(result.message));
      setOpen(false);
      setReason('');
      if (onDone) onDone();
      else if (afterSuccess && result.message !== 'wipeFailed') router.push(afterSuccess);
      else router.refresh();
    });
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <Button
          variant={config.variant}
          className={compact ? 'min-h-11 text-xs' : ''}
          onClick={() => {
            setMessage(undefined);
            setOpen(true);
          }}>
          {t(config.label)}
        </Button>
        {message ? (
          <p role="status" className="text-muted text-sm">
            {message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="bg-background flex flex-col gap-2 rounded-2xl p-3">
      <p className="font-semibold">{t(config.label)}</p>
      <p className="text-muted text-sm">{t(config.hint)}</p>
      {kind === 'wipe' ? (
        <p className="rounded-xl bg-red-600/15 p-2 text-sm">{t('wipeWarning')}</p>
      ) : null}
      <label htmlFor={id} className="text-muted text-sm font-medium">
        {t('reasonLabel')}
      </label>
      <textarea
        id={id}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        minLength={3}
        maxLength={500}
        rows={2}
        placeholder={t('reasonPlaceholder')}
        className="bg-surface rounded-2xl px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
      />
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
          {t('cancel')}
        </Button>
        <Button
          variant={config.variant === 'danger' ? 'danger' : 'primary'}
          loading={pending}
          disabled={reason.trim().length < 3}
          onClick={confirm}>
          {t('confirm')}
        </Button>
      </div>
    </div>
  );
}
