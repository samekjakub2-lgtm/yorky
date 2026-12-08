'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Avatar } from '@/components/avatar';
import { buttonClassName } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ChatIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/page-header';
import { useConversations } from '@/features/chat/api';
import { useMessageTime } from '@/features/chat/use-message-time';
import { useSignedPhotoUrls } from '@/features/profile/api';

export function ChatListView() {
  const t = useTranslations('chat');
  const tCommon = useTranslations('common');
  const conversations = useConversations();
  const formatTime = useMessageTime();
  // Otvorená konverzácia – zvýraznená v ľavom paneli na desktope.
  const pathname = usePathname();
  // Hlavné fotky druhých strán – jedna dávka podpísaných URL (inkognito server nevráti).
  const photoUrls = useSignedPhotoUrls(
    conversations.data?.flatMap((c) => (c.primary_photo_path ? [c.primary_photo_path] : [])) ?? [],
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
    if (conversations.data.length === 0) {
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
      <ul className="flex flex-col gap-1.5">
        {conversations.data.map((c) => {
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
                        <span className="sr-only">{t('unread', { count: c.unread_count })}</span>
                      </span>
                    ) : null}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <>
      <PageHeader title={t('title')} />
      {renderBody()}
    </>
  );
}
