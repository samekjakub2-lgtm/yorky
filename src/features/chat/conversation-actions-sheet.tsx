'use client';

import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { useDeleteConversation, useSetConversationArchived } from '@/features/chat/api';

export type ConversationActionsMode = 'menu' | 'delete';

/**
 * Možnosti chatu (iba pre mňa): Archivovať / Vrátiť z archívu a Zmazať chat (→ potvrdenie
 * so zrušením prístupu k albumom, predvolene zapnutým). Volá sa z hlavičky chatu (•••)
 * aj z potiahnutia riadku v zozname (rovno potvrdenie zmazania). Volajúci ho pripojí iba
 * keď má byť otvorený – stav sa tak pri každom otvorení začne odznova.
 */
export function ConversationActionsSheet({
  initialMode = 'menu',
  conversationId,
  name,
  isArchived,
  onClose,
  onArchived,
  onDeleted,
}: {
  initialMode?: ConversationActionsMode;
  conversationId: string;
  name: string;
  isArchived: boolean;
  onClose: () => void;
  onArchived?: (archived: boolean) => void;
  onDeleted?: () => void;
}) {
  const t = useTranslations('chat.manage');
  const tCommon = useTranslations('common');
  const archive = useSetConversationArchived();
  const remove = useDeleteConversation();
  const [mode, setMode] = useState<ConversationActionsMode>(initialMode);
  const [revokeAlbums, setRevokeAlbums] = useState(true);
  const [error, setError] = useState(false);

  const onToggleArchive = async () => {
    try {
      await archive.mutateAsync({ conversationId, archived: !isArchived });
      onClose();
      onArchived?.(!isArchived);
    } catch {
      setError(true);
    }
  };

  const onDelete = async () => {
    try {
      await remove.mutateAsync({ conversationId, revokeAlbums });
      onClose();
      onDeleted?.();
    } catch {
      setError(true);
    }
  };

  return (
    <BottomSheet
      open
      title={mode === 'delete' ? t('deleteTitle') : t('title')}
      closeLabel={tCommon('close')}
      onClose={onClose}>
      <div className="flex flex-col gap-2 pb-2">
        {mode === 'menu' ? (
          <>
            <button
              type="button"
              disabled={archive.isPending}
              onClick={() => void onToggleArchive()}
              className="bg-surface flex min-h-12 items-center gap-3 rounded-2xl px-4 text-left font-semibold disabled:opacity-50">
              {isArchived ? (
                <ArchiveRestore aria-hidden className="text-muted size-5" />
              ) : (
                <Archive aria-hidden className="text-muted size-5" />
              )}
              {isArchived ? t('unarchive') : t('archive')}
            </button>
            <p className="text-muted px-1 pb-1 text-xs">{t('archiveHint')}</p>
            <button
              type="button"
              onClick={() => setMode('delete')}
              className="bg-surface flex min-h-12 items-center gap-3 rounded-2xl px-4 text-left font-semibold text-red-600">
              <Trash2 aria-hidden className="size-5" />
              {t('delete')}
            </button>
          </>
        ) : (
          <>
            <p className="text-sm">{t('deleteConfirm', { name })}</p>
            <label className="flex min-h-12 items-center justify-between gap-4">
              <span className="text-sm">{t('revokeAlbums')}</span>
              <input
                type="checkbox"
                className="accent-accent size-6 shrink-0"
                checked={revokeAlbums}
                onChange={(e) => setRevokeAlbums(e.target.checked)}
              />
            </label>
            <Button variant="danger" loading={remove.isPending} onClick={() => void onDelete()}>
              <Trash2 aria-hidden className="mr-2 size-4" />
              {t('deleteAction')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => (initialMode === 'delete' ? onClose() : setMode('menu'))}>
              {tCommon('cancel')}
            </Button>
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {tCommon('errors.generic')}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
