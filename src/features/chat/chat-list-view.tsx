'use client';

import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Avatar } from '@/components/avatar';
import { buttonClassName } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ChatIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/page-header';
import { SwipeActionsRow } from '@/components/swipe-actions-row';
import { useConversations, useSetConversationArchived } from '@/features/chat/api';
import { ConversationActionsSheet } from '@/features/chat/conversation-actions-sheet';
import { useMessageTime } from '@/features/chat/use-message-time';
import { useSignedPhotoUrls } from '@/features/profile/api';

/** Ako dlho ostane hláška „Chat archivovaný · Späť“. */
const UNDO_MS = 5000;

type SheetState = { conversationId: string; name: string; isArchived: boolean };

export function ChatListView() {
  const t = useTranslations('chat');
  const tManage = useTranslations('chat.manage');
  const tCommon = useTranslations('common');
  const conversations = useConversations();
  const archive = useSetConversationArchived();
  const formatTime = useMessageTime();
  const router = useRouter();
  // Otvorená konverzácia – zvýraznená v ľavom paneli na desktope.
  const pathname = usePathname();
  const [showArchived, setShowArchived] = useState(false);
  const [deleteSheet, setDeleteSheet] = useState<SheetState | null>(null);
  const [undo, setUndo] = useState<{ conversationId: string } | null>(null);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const all = conversations.data ?? [];
  const archivedCount = all.filter((c) => c.is_archived).length;
  const visible = all.filter((c) => c.is_archived === showArchived);

  const setArchived = (conversationId: string, archived: boolean) => {
    archive.mutate({ conversationId, archived });
    setUndo(archived ? { conversationId } : null);
  };
  // Hlavné fotky druhých strán – jedna dávka podpísaných URL (inkognito server nevráti).
  const photoUrls = useSignedPhotoUrls(
    all.flatMap((c) => (c.primary_photo_path ? [c.primary_photo_path] : [])),
  );

  const renderBody = () => {
    if (conversations.isPending) return <p className="text-muted">{tCommon('loading')}</p>;
    if (conversations.isError) {
      return (
        <div className="flex flex-col items-start gap-2">
          <p className="text-muted">{t('errors.loadFailed')}</p>
          <button
            type="button"
            onClick={() => void conversations.refetch()}
            className="bg-surface min-h-11 rounded-xl px-4 text-sm font-semibold">
            {tCommon('retry')}
          </button>
        </div>
      );
    }
    if (all.length === 0) {
      return (
        <EmptyState
          illustration={<ChatIllustration />}
          title={t('empty')}
          body={t('emptyBody')}
          action={
            <Link href="/discover" className={buttonClassName()}>
              {t('browse')}
            </Link>
          }
        />
      );
    }

    return (
      <>
        {!showArchived && archivedCount > 0 ? (
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="text-muted mb-2 flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold">
            <Archive aria-hidden className="size-5" />
            <span className="flex-1 text-left">
              {tManage('archivedLink', { count: archivedCount })}
            </span>
            <ChevronRight aria-hidden className="size-4" />
          </button>
        ) : null}
        {visible.length === 0 ? (
          <p className="text-muted px-1 py-4 text-sm">
            {showArchived ? tManage('archivedEmpty') : tManage('allArchived')}
          </p>
        ) : null}
        <ul className="flex flex-col gap-1.5">
          {visible.map((c) => {
            const lastBody =
              c.last_message_kind === 'album'
                ? t('album.preview')
                : c.last_message_kind === 'album_request'
                  ? t('albumRequest.preview')
                  : c.last_message_kind === 'deleted'
                    ? t('unsend.deleted')
                    : c.last_message_kind === 'view_once'
                      ? t('viewOnce.preview')
                      : c.last_message_kind === 'voice'
                        ? t('voice.preview')
                        : c.last_message_is_photo
                          ? t('photo.preview')
                          : c.last_message_body;
            const preview = lastBody
              ? c.last_message_from_me
                ? t('you', { body: lastBody })
                : lastBody
              : t('noMessages');
            const hasUnread = c.unread_count > 0;
            const isOpen = pathname === `/chat/${c.conversation_id}`;
            return (
              <li key={c.conversation_id}>
                <SwipeActionsRow
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setArchived(c.conversation_id, !c.is_archived);
                        }}
                        className="bg-accent-soft text-foreground flex w-18 flex-col items-center justify-center gap-1 text-xs font-semibold">
                        {c.is_archived ? (
                          <ArchiveRestore aria-hidden className="size-5" />
                        ) : (
                          <Archive aria-hidden className="size-5" />
                        )}
                        {c.is_archived ? tManage('unarchiveShort') : tManage('archiveShort')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteSheet({
                            conversationId: c.conversation_id,
                            name: c.display_name,
                            isArchived: c.is_archived,
                          });
                        }}
                        className="flex w-18 flex-col items-center justify-center gap-1 bg-red-600 text-xs font-semibold text-white">
                        <Trash2 aria-hidden className="size-5" />
                        {tManage('deleteShort')}
                      </button>
                    </>
                  }>
                  <Link
                    href={`/chat/${c.conversation_id}`}
                    aria-current={isOpen ? 'page' : undefined}
                    className={`active:bg-accent-soft flex min-h-16 items-center gap-3 rounded-2xl px-4 py-2 ${
                      isOpen ? 'bg-surface lg:bg-accent-soft' : 'bg-surface lg:hover:bg-accent-soft'
                    }`}>
                    <Avatar
                      name={c.display_name}
                      seed={c.user_id}
                      photoUrl={
                        c.primary_photo_path ? photoUrls.data?.get(c.primary_photo_path) : undefined
                      }
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-semibold">{c.display_name}</span>
                        {c.last_message_at ? (
                          <span className="text-muted shrink-0 text-xs">
                            {formatTime(c.last_message_at)}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span
                          className={`truncate text-sm ${hasUnread ? 'font-semibold' : 'text-muted'}`}>
                          {preview}
                        </span>
                        {hasUnread ? (
                          <span className="bg-accent text-on-accent flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-semibold">
                            <span aria-hidden>{c.unread_count}</span>
                            <span className="sr-only">
                              {t('unread', { count: c.unread_count })}
                            </span>
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </SwipeActionsRow>
              </li>
            );
          })}
        </ul>
      </>
    );
  };

  return (
    <>
      {showArchived ? (
        <PageHeader title={tManage('archivedTitle')}>
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className="text-accent -mr-2 flex min-h-11 items-center gap-1 px-2 text-sm font-semibold">
            <ChevronLeft aria-hidden className="size-4" />
            {tManage('backToChats')}
          </button>
        </PageHeader>
      ) : (
        <PageHeader title={t('title')} />
      )}
      {renderBody()}
      {deleteSheet ? (
        <ConversationActionsSheet
          initialMode="delete"
          conversationId={deleteSheet.conversationId}
          name={deleteSheet.name}
          isArchived={deleteSheet.isArchived}
          onClose={() => setDeleteSheet(null)}
          onDeleted={() => {
            if (pathname === `/chat/${deleteSheet.conversationId}`) router.push('/chat');
          }}
        />
      ) : null}
      {undo ? (
        <div
          role="status"
          className="bg-foreground text-background fixed inset-x-4 bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom)+0.75rem)] z-40 flex items-center gap-3 rounded-2xl py-1 pr-1 pl-4 shadow-lg md:right-6 md:bottom-6 md:left-auto md:w-96">
          <span className="flex-1 text-sm">{tManage('archivedToast')}</span>
          <button
            type="button"
            onClick={() => {
              archive.mutate({ conversationId: undo.conversationId, archived: false });
              setUndo(null);
            }}
            className="min-h-11 rounded-xl px-4 text-sm font-semibold">
            {tManage('undo')}
          </button>
        </div>
      ) : null}
    </>
  );
}
