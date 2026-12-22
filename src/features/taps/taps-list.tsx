'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Avatar } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { HeartsIllustration } from '@/components/illustrations';
import { useStartConversation } from '@/features/chat/api';
import { useStartChatError } from '@/features/chat/start-chat-error';
import { useReceivedTaps } from '@/features/taps/api';
import { TAP_EMOJI } from '@/features/taps/schemas';
import { TapButtons } from '@/features/taps/tap-buttons';

/** Prijaté žmurknutia za 30 dní – hneď odpísať alebo žmurknúť späť. */
export function TapsList() {
  const t = useTranslations('taps');
  const tCommon = useTranslations('common');
  const tProfile = useTranslations('profile');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const taps = useReceivedTaps();
  const startChat = useStartConversation();
  const startChatError = useStartChatError();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();

  const onMessage = async (userId: string) => {
    try {
      const conversationId = await startChat.mutateAsync(userId);
      router.push(`/chat/${conversationId}`);
    } catch (e) {
      setNotice(startChatError(e, t('errors.chatFailed')));
    }
  };

  if (taps.isPending) return <p className="text-muted">{tCommon('loading')}</p>;
  if (taps.isError) return <p className="text-muted">{tCommon('errors.generic')}</p>;

  return (
    <div className="flex flex-col gap-3">
      {notice ? (
        <p role="status" className="bg-surface rounded-2xl p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {taps.data.length === 0 ? (
        <EmptyState
          illustration={<HeartsIllustration />}
          title={t('emptyTitle')}
          body={t('empty')}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {taps.data.map((tap) => (
            <li key={tap.tap_id} className="bg-surface flex flex-col gap-3 rounded-2xl p-3">
              <Link href={`/discover/${tap.user_id}`} className="flex min-h-11 items-center gap-3">
                <Avatar name={tap.display_name} seed={tap.user_id} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">
                    {tCommon('nameAge', {
                      name: tap.display_name,
                      age: tProfile('age', { count: tap.age }),
                    })}
                  </span>
                  <span className="text-muted text-sm">
                    {t('receivedLine', {
                      emoji: TAP_EMOJI[tap.tap_type],
                      type: t(`types.${tap.tap_type}`),
                      time: format.relativeTime(new Date(tap.created_at), now),
                    })}
                  </span>
                </span>
              </Link>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onMessage(tap.user_id)}
                  disabled={startChat.isPending}
                  className="bg-brand text-on-brand min-h-11 flex-1 rounded-xl px-4 text-sm font-semibold">
                  {t('reply')}
                </button>
                <TapButtons
                  compact
                  userId={tap.user_id}
                  canTap={tap.can_tap_back}
                  onNotice={setNotice}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted text-xs">{t('retention')}</p>
    </div>
  );
}
