'use client';

import { MessageCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { useStartConversation } from '@/features/chat/api';
import { useStartChatError } from '@/features/chat/start-chat-error';
import { useSendTap } from '@/features/taps/api';
import { TapButtons } from '@/features/taps/tap-buttons';
import type { TapType } from '@/features/taps/schemas';

const NOTICE_MS = 3_000;

/**
 * Rýchle akcie z karty v Okolí (žmurknutie, správa) a krátke hlásenie o výsledku.
 * Žmurknutie limituje server (1× za 24 h na pár) – pri opakovaní vráti „cooldown“.
 */
export function useTileActions() {
  const t = useTranslations('taps');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const tap = useSendTap();
  const startChat = useStartConversation();
  const startChatError = useStartChatError();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const sendTap = async (userId: string, type: TapType) => {
    try {
      const result = await tap.send({ userId, type });
      setNotice(result === 'cooldown' ? t('cooldown') : t('sent'));
    } catch (e) {
      setNotice(
        e instanceof Error && e.message === 'rate_limited'
          ? tCommon('errors.rateLimited')
          : t('errors.failed'),
      );
    }
  };

  const message = async (userId: string) => {
    try {
      const conversationId = await startChat.mutateAsync(userId);
      router.push(`/chat/${conversationId}`);
    } catch (e) {
      setNotice(startChatError(e, tCommon('errors.generic')));
    }
  };

  const isPending = (userId: string) =>
    tap.isPending(userId) || (startChat.isPending && startChat.variables === userId);

  return { notice, setNotice, sendTap, message, isPending, messagePending: startChat.isPending };
}

/** Krátke hlásenie nad spodnou lištou (žmurknutie odoslané, už si žmurkol…). */
export function ActionNotice({ message }: { message: string | null }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-4 bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom)+0.75rem)] z-30 mx-auto max-w-sm rounded-2xl bg-[var(--night)] px-4 py-3 text-center text-sm font-semibold text-white shadow-xl md:bottom-6 ${
        message ? '' : 'sr-only'
      }`}>
      {message}
    </p>
  );
}

/** Mobil: spodný panel s 👋 🔥 👀 a „Napísať správu“ pre jednu kartu. */
export function QuickActionsSheet({
  person,
  onClose,
  onNotice,
  onMessage,
  messagePending,
}: {
  person: { id: string; displayName: string } | null;
  onClose: () => void;
  onNotice: (message: string) => void;
  onMessage: (userId: string) => void;
  messagePending: boolean;
}) {
  const t = useTranslations('discovery.tile');
  const tCommon = useTranslations('common');
  const tTaps = useTranslations('taps');

  return (
    <BottomSheet
      open={person !== null}
      title={person ? t('sheetTitle', { name: person.displayName }) : ''}
      closeLabel={tCommon('close')}
      onClose={onClose}>
      {person ? (
        <div className="flex flex-col gap-4 pb-[env(safe-area-inset-bottom)]">
          <section className="flex flex-col gap-2">
            <h3 className="text-muted text-sm font-semibold">{tTaps('title')}</h3>
            {/* can_tap Okolie nevracia – pri opakovaní do 24 h server odpovie „cooldown“. */}
            <TapButtons
              userId={person.id}
              canTap
              onNotice={(message) => {
                onNotice(message);
                onClose();
              }}
            />
          </section>
          <Button loading={messagePending} onClick={() => onMessage(person.id)}>
            <span className="flex items-center gap-2">
              <MessageCircle aria-hidden className="size-5" />
              {t('messageShort')}
            </span>
          </Button>
        </div>
      ) : null}
    </BottomSheet>
  );
}
