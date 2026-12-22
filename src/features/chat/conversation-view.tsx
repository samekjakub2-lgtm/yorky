'use client';

import { Ellipsis } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Avatar } from '@/components/avatar';
import { useUserId } from '@/features/auth/user-context';
import {
  useConversation,
  useMarkConversationRead,
  useMessages,
  useSendMessage,
} from '@/features/chat/api';
import { ShareAlbumButton } from '@/features/albums/share-album-button';
import { isSendShortcut } from '@/features/chat/compose-keys';
import { ConversationActionsSheet } from '@/features/chat/conversation-actions-sheet';
import { MessageBubble } from '@/features/chat/message-bubble';
import { chronological } from '@/features/chat/messages-cache';
import { clearPendingDraft, peekPendingDraft } from '@/features/chat/pending-draft';
import { PhotoComposer } from '@/features/chat/photo-composer';
import { useMessageTime } from '@/features/chat/use-message-time';
import { useAutoGrow } from '@/features/chat/use-auto-grow';
import { useTyping } from '@/features/chat/use-typing';
import { PUSH_PROMPT_SLOT_ID } from '@/features/push/prompt-signal';
import { VoiceComposer } from '@/features/chat/voice-composer';
import { useSignedPhotoUrls } from '@/features/profile/api';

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
  const partnerPhotoPath = conversation.data?.primary_photo_path;
  const partnerPhotos = useSignedPhotoUrls(partnerPhotoPath ? [partnerPhotoPath] : []);
  const partnerPhotoUrl = partnerPhotoPath ? partnerPhotos.data?.get(partnerPhotoPath) : undefined;
  // Text z profilu („Odpovedať na toto“, žiadosť o album) – iba z pamäte, nikdy z URL.
  const [prefill] = useState(() => peekPendingDraft(conversationId));
  const [draft, setDraft] = useState(prefill ?? '');
  const [showNewPill, setShowNewPill] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();

  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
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

  // Predvyplnený text: použi raz, kurzor na koniec, aby sa dalo hneď dopísať a odoslať.
  useEffect(() => {
    if (prefill === undefined) return;
    clearPendingDraft(conversationId);
    const el = draftRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [conversationId, prefill]);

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

  // Pole správy rastie s textom; keď zväčší/zmenší výšku, zoznam správ nad ním ostane dole.
  const keepBottomOnComposerResize = useCallback(() => {
    const el = scrollRef.current;
    if (el && nearBottomRef.current) el.scrollTop = el.scrollHeight;
  }, []);
  useAutoGrow(draftRef, draft, keepBottomOnComposerResize);
  // Zoznam sa zníži aj inak ako písaním (výzva na upozornenia nad poľom) – posledná správa ostane vidieť.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(keepBottomOnComposerResize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [keepBottomOnComposerResize]);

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

  /** Enter odošle (cez formulár, teda rovnakou cestou ako tlačidlo), Shift+Enter = nový riadok. */
  const onDraftKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const { key, shiftKey, altKey, keyCode } = event;
    const isComposing = event.nativeEvent.isComposing;
    if (!isSendShortcut({ key, shiftKey, altKey, keyCode, isComposing })) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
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
    <div className="flex h-[calc(100dvh-var(--bottom-nav)-env(safe-area-inset-bottom)-env(safe-area-inset-top))] flex-col md:h-[calc(100dvh-2rem-env(safe-area-inset-top))] lg:h-full">
      <header className="-mx-4 flex shrink-0 items-center gap-2 px-2 pb-2 md:pt-4 lg:mx-0 lg:border-b lg:border-black/5 lg:px-0 lg:dark:border-white/10">
        <Link
          href="/chat"
          aria-label={t('back')}
          className="flex size-11 shrink-0 items-center justify-center text-2xl lg:hidden">
          <span aria-hidden>‹</span>
        </Link>
        {conversation.data ? (
          <ConversationPartner
            partner={conversation.data}
            photoUrl={partnerPhotoUrl}
            typingLabel={typing.isOtherTyping ? t('typing') : null}
          />
        ) : null}
        {conversation.data ? (
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-haspopup="dialog"
            aria-label={t('manage.open', { name: conversation.data.display_name })}
            className="text-muted ml-auto flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
            <Ellipsis aria-hidden className="size-6" />
          </button>
        ) : null}
      </header>
      {menuOpen && conversation.data ? (
        <ConversationActionsSheet
          conversationId={conversationId}
          name={conversation.data.display_name}
          isArchived={conversation.data.is_archived}
          onClose={() => setMenuOpen(false)}
          onArchived={(archived) => {
            if (archived) router.push('/chat');
          }}
          onDeleted={() => router.push('/chat')}
        />
      ) : null}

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
                    partnerId={conversation.data?.user_id ?? null}
                    conversationId={conversationId}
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
            className="bg-brand text-on-brand absolute bottom-2 left-1/2 min-h-11 -translate-x-1/2 rounded-full px-4 text-sm font-semibold shadow-lg">
            {t('newMessages')}
          </button>
        ) : null}
      </div>

      <div id={PUSH_PROMPT_SLOT_ID} className="shrink-0" />
      <form onSubmit={onSubmit} className="relative -mx-4 flex shrink-0 flex-col gap-1 px-4 py-2">
        {send.isError ? (
          <p role="alert" className="text-sm text-red-600">
            {send.error.message === 'rate_limited' ? t('errors.tooFast') : t('errors.sendFailed')}
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <PhotoComposer
            conversationId={conversationId}
            userId={userId}
            disabled={!conversation.data}
          />
          <ShareAlbumButton conversationId={conversationId} disabled={!conversation.data} />
          <label className="sr-only" htmlFor="chat-message">
            {t('messageLabel')}
          </label>
          <textarea
            ref={draftRef}
            id="chat-message"
            rows={1}
            value={draft}
            maxLength={MAX_LENGTH}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={onDraftKeyDown}
            onBlur={typing.stopTyping}
            placeholder={t('inputPlaceholder')}
            enterKeyHint="send"
            className="bg-surface placeholder:text-muted max-h-41 min-h-11 min-w-0 flex-1 resize-none overflow-y-hidden rounded-2xl px-4 py-2.5 text-base leading-6 outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          {/* Prázdne pole → mikrofón (hlasovka), inak Odoslať. */}
          {draft.trim() ? (
            <button
              type="submit"
              // Na mobile by ťuknutie najprv zobralo fokus poľu: klávesnica sa zavrie, spodná lišta sa
              // vráti, tlačidlo poskočí a klik ho minie. Bez presunu fokusu sa odošle hneď a klávesnica ostane.
              onMouseDown={(event) => event.preventDefault()}
              disabled={send.isPending || !conversation.data}
              aria-busy={send.isPending}
              className="bg-brand text-on-brand min-h-11 rounded-2xl px-4 text-sm font-semibold disabled:opacity-50">
              {t('send')}
            </button>
          ) : (
            <VoiceComposer
              conversationId={conversationId}
              userId={userId}
              disabled={!conversation.data}
              onStart={typing.stopTyping}
            />
          )}
        </div>
      </form>
    </div>
  );
}

/**
 * Hlavička konverzácie: fotka a meno druhej strany. Klik otvorí jeho profil – iba ak ho
 * server dovolí zobraziť (nie inkognito); inak iba text.
 */
function ConversationPartner({
  partner,
  photoUrl,
  typingLabel,
}: {
  partner: { user_id: string; display_name: string; profile_visible: boolean };
  photoUrl: string | undefined;
  typingLabel: string | null;
}) {
  const t = useTranslations('chat');
  const content = (
    <>
      <Avatar name={partner.display_name} seed={partner.user_id} size="sm" photoUrl={photoUrl} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-lg leading-tight font-semibold">{partner.display_name}</span>
        {/* „Píše…“ má prednosť pred nápovedou „Zobraziť profil“. */}
        <span
          aria-hidden
          className={`h-4 text-xs leading-4 ${typingLabel ? 'text-accent' : 'text-muted'}`}>
          {typingLabel ?? (partner.profile_visible ? t('viewProfile') : null)}
        </span>
      </span>
    </>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <h1 className="sr-only">{partner.display_name}</h1>
      {partner.profile_visible ? (
        <Link
          href={`/discover/${partner.user_id}`}
          aria-label={t('openProfile', { name: partner.display_name })}
          className="flex min-h-11 min-w-0 items-center gap-2 self-start rounded-xl pr-2 active:opacity-70">
          {content}
        </Link>
      ) : (
        <div className="flex min-h-11 min-w-0 items-center gap-2">{content}</div>
      )}
      <p aria-live="polite" className="sr-only">
        {typingLabel}
      </p>
    </div>
  );
}
