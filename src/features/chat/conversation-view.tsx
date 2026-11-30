'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Avatar } from '@/components/avatar';
import { useUserId } from '@/features/auth/user-context';
import {
  useConversation,
  useMarkConversationRead,
  useMessages,
  useSendMessage,
} from '@/features/chat/api';
import { MessageBubble } from '@/features/chat/message-bubble';
import { chronological } from '@/features/chat/messages-cache';
import { PhotoComposer } from '@/features/chat/photo-composer';
import { useMessageTime } from '@/features/chat/use-message-time';
import { useTyping } from '@/features/chat/use-typing';

const MAX_LENGTH = 2000;
/** Do akej vzdialenosti od spodku (px) sa počíta „som dole“ – nová správa vtedy posunie zoznam. */
const NEAR_BOTTOM_PX = 120;

export function ConversationView({ conversationId }: { conversationId: string }) {
  const t = useTranslations('chat');
  const tCommon = useTranslations('common');
  const userId = useUserId();
  const conversation = useConversation(conversationId);
  const messages = useMessages(conversationId);
  const send = useSendMessage(conversationId);
  const markRead = useMarkConversationRead(conversationId);
  const typing = useTyping(conversationId);
  const formatTime = useMessageTime();
  const [draft, setDraft] = useState('');
  const [showNewPill, setShowNewPill] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const initialScrollDoneRef = useRef(false);
  /** Výška a pozícia pred dočítaním starších správ – po vykreslení ich dorovnáme. */
  const anchorRef = useRef<{ height: number; top: number } | null>(null);

  const list = chronological(messages.data);
  const oldestId = list[0]?.id;
  const lastMessage = list.at(-1);
  const lastMessageId = lastMessage?.id;
  const lastFromOther = lastMessage && lastMessage.sender_id !== userId ? lastMessage.id : null;
  const hasUnread = list.some((m) => m.sender_id !== userId && !m.read_at);
  const { mutate: markAsRead } = markRead;
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = messages;
  const { clearOtherTyping } = typing;

  // Pri otvorení a pri novej prijatej správe označ konverzáciu ako prečítanú.
  useEffect(() => {
    if (hasUnread) markAsRead();
  }, [hasUnread, lastMessageId, markAsRead]);

  // Prišla správa od druhej strany → „Píše…“ hneď skry.
  useEffect(() => {
    if (lastFromOther) clearOtherTyping();
  }, [lastFromOther, clearOtherTyping]);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    nearBottomRef.current = true;
    setShowNewPill(false);
  }, []);

  // Dočítané staršie správy: zachovaj pozícu, aby obsah neposkočil.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const anchor = anchorRef.current;
    if (!el || !anchor) return;
    el.scrollTop = anchor.top + (el.scrollHeight - anchor.height);
    anchorRef.current = null;
  }, [oldestId]);

  // Prvé načítanie → na koniec. Nová správa → na koniec, iba ak som bol dole
  // alebo som ju poslal ja; inak ukáž tlačidlo „Nové správy“.
  useLayoutEffect(() => {
    if (!lastMessageId) return;
    if (!initialScrollDoneRef.current || nearBottomRef.current || lastFromOther === null) {
      initialScrollDoneRef.current = true;
      scrollToBottom();
    } else {
      setShowNewPill(true);
    }
  }, [lastMessageId, lastFromOther, scrollToBottom]);

  const loadOlder = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return;
    anchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
    void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  // Posun k hornému okraju → dočítaj ďalších 50 starších správ.
  useEffect(() => {
    const root = scrollRef.current;
    const sentinel = topSentinelRef.current;
    if (!root || !sentinel || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && initialScrollDoneRef.current) loadOlder();
      },
      { root, rootMargin: '200px 0px 0px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, loadOlder]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    nearBottomRef.current = nearBottom;
    if (nearBottom) setShowNewPill(false);
  };

  const onDraftChange = (value: string) => {
    setDraft(value);
    if (value.trim()) typing.notifyTyping();
    else typing.stopTyping();
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || send.isPending) return;
    typing.stopTyping();
    send.mutate(body, { onSuccess: () => setDraft('') });
  };

  if (conversation.isSuccess && conversation.data === null) {
    return (
      <div className="flex flex-col gap-4 pt-4">
        <p className="text-muted">{t('notFound')}</p>
        <Link href="/chat" className="text-accent min-h-11 font-semibold">
          {t('back')}
        </Link>
      </div>
    );
  }

  // Index mojej poslednej prečítanej správy – „Prečítané“ zobrazíme iba pod ňou.
  const lastReadOwnIndex = list.findLastIndex((m) => m.sender_id === userId && m.read_at);

  return (
    <div className="flex h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] flex-col">
      <header className="bg-background -mx-4 flex shrink-0 items-center gap-2 px-2 pb-2">
        <Link
          href="/chat"
          aria-label={t('back')}
          className="flex size-11 shrink-0 items-center justify-center text-2xl">
          <span aria-hidden>‹</span>
        </Link>
        {conversation.data ? (
          <>
            <Avatar
              name={conversation.data.display_name}
              seed={conversation.data.user_id}
              size="sm"
            />
            <div className="flex min-w-0 flex-col">
              <h1 className="truncate text-lg leading-tight font-semibold">
                {conversation.data.display_name}
              </h1>
              <p aria-live="polite" className="text-accent h-4 text-xs leading-4">
                {typing.isOtherTyping ? t('typing') : null}
              </p>
            </div>
          </>
        ) : null}
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="-mx-4 h-full overflow-y-auto overscroll-contain px-4 [overflow-anchor:none]">
          <section aria-live="polite" className="flex min-h-full flex-col gap-1 py-2">
            {messages.isPending ? (
              <p className="text-muted m-auto">{tCommon('loading')}</p>
            ) : messages.isError && list.length === 0 ? (
              <div className="m-auto flex flex-col items-center gap-2">
                <p className="text-muted">{t('errors.loadFailed')}</p>
                <button
                  type="button"
                  onClick={() => void messages.refetch()}
                  className="bg-surface min-h-11 rounded-xl px-4 text-sm font-semibold">
                  {tCommon('retry')}
                </button>
              </div>
            ) : list.length === 0 ? (
              <p className="text-muted m-auto text-center">{t('noMessages')}</p>
            ) : (
              <>
                <div ref={topSentinelRef} />
                {hasNextPage ? (
                  <button
                    type="button"
                    onClick={loadOlder}
                    disabled={isFetchingNextPage}
                    aria-busy={isFetchingNextPage}
                    className="text-muted mx-auto mb-2 min-h-11 px-4 text-sm disabled:opacity-60">
                    {isFetchingNextPage ? t('loadingOlder') : t('loadOlder')}
                  </button>
                ) : null}
                {messages.isFetchNextPageError ? (
                  <p role="alert" className="text-center text-sm text-red-600">
                    {t('errors.loadFailed')}
                  </p>
                ) : null}
                {list.map((m, index) => (
                  <MessageBubble
                    key={m.id}
                    message={m}
                    mine={m.sender_id === userId}
                    meta={
                      index === lastReadOwnIndex
                        ? `${formatTime(m.created_at)} · ${t('read')}`
                        : formatTime(m.created_at)
                    }
                  />
                ))}
              </>
            )}
          </section>
        </div>

        {showNewPill ? (
          <button
            type="button"
            onClick={scrollToBottom}
            className="bg-brand absolute bottom-2 left-1/2 min-h-11 -translate-x-1/2 rounded-full px-4 text-sm font-semibold text-white shadow-lg">
            {t('newMessages')}
          </button>
        ) : null}
      </div>

      <form
        onSubmit={onSubmit}
        className="bg-background -mx-4 flex shrink-0 flex-col gap-1 px-4 py-2">
        {send.isError ? (
          <p role="alert" className="text-sm text-red-600">
            {t('errors.sendFailed')}
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <PhotoComposer
            conversationId={conversationId}
            userId={userId}
            disabled={!conversation.data}
          />
          <label className="sr-only" htmlFor="chat-message">
            {t('messageLabel')}
          </label>
          <textarea
            id="chat-message"
            rows={1}
            value={draft}
            maxLength={MAX_LENGTH}
            onChange={(event) => onDraftChange(event.target.value)}
            onBlur={typing.stopTyping}
            placeholder={t('inputPlaceholder')}
            enterKeyHint="send"
            className="bg-surface placeholder:text-muted max-h-32 min-h-11 flex-1 resize-none rounded-2xl px-4 py-2.5 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || send.isPending || !conversation.data}
            aria-busy={send.isPending}
            className="bg-brand min-h-11 rounded-2xl px-4 text-sm font-semibold text-white disabled:opacity-50">
            {t('send')}
          </button>
        </div>
      </form>
    </div>
  );
}
