'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Avatar } from '@/components/avatar';
import { buttonClassName } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { HeartsIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/page-header';
import { useStartConversation } from '@/features/chat/api';
import { useStartChatError } from '@/features/chat/start-chat-error';
import { useIncomingLikes, useMatches, useToggleLike } from '@/features/likes/api';
import { LIKES_TABS, type LikesTab } from '@/features/likes/tabs';
import { usePremium } from '@/features/premium/use-premium';
import { ProfileViewsSection } from '@/features/profile-views/views-section';
import { TapsList } from '@/features/taps/taps-list';

type Person = { user_id: string; display_name: string; age: number };

export function LikesView({ initialTab = 'likes' }: { initialTab?: LikesTab }) {
  const t = useTranslations('likes');
  const tProfile = useTranslations('profile');
  const tCommon = useTranslations('common');
  const premium = usePremium();
  const isPremium = premium.data === true;
  const matches = useMatches();
  const incoming = useIncomingLikes(isPremium);
  const like = useToggleLike();
  const startChat = useStartConversation();
  const startChatError = useStartChatError();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const [tab, setTab] = useState<LikesTab>(initialTab);

  const onToggle = async (person: Person) => {
    try {
      const matchId = await like.toggle(person.user_id);
      if (matchId) setNotice(t('matchBody', { name: person.display_name }));
    } catch {
      setNotice(t('errors.likeFailed'));
    }
  };

  const onMessage = async (person: Person) => {
    try {
      const conversationId = await startChat.mutateAsync(person.user_id);
      router.push(`/chat/${conversationId}`);
    } catch (e) {
      setNotice(startChatError(e, t('errors.chatFailed')));
    }
  };

  const renderList = (people: Person[], empty: string, actionLabel: string, withMessage = false) =>
    people.length === 0 ? (
      <p className="text-muted text-sm">{empty}</p>
    ) : (
      <ul className="flex flex-col gap-2 md:grid md:grid-cols-2 xl:grid-cols-3">
        {people.map((person) => (
          <li key={person.user_id} className="bg-surface flex flex-col gap-3 rounded-2xl p-3">
            <Link
              href={`/discover/${person.user_id}`}
              className="flex min-h-11 min-w-0 items-center gap-3 rounded-xl active:opacity-70">
              <Avatar name={person.display_name} seed={person.user_id} />
              <span className="min-w-0 flex-1 truncate font-medium">
                {tCommon('nameAge', {
                  name: person.display_name,
                  age: tProfile('age', { count: person.age }),
                })}
              </span>
            </Link>
            <div className="flex items-center gap-2">
              {withMessage ? (
                <button
                  type="button"
                  onClick={() => void onMessage(person)}
                  disabled={startChat.isPending}
                  className="bg-brand text-on-brand min-h-11 flex-1 rounded-xl px-4 text-sm font-semibold">
                  {t('actions.message')}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void onToggle(person)}
                disabled={like.isPending(person.user_id)}
                className="bg-background min-h-11 flex-1 rounded-xl px-4 text-sm font-semibold">
                {actionLabel}
              </button>
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <PageHeader title={t('title')} />
      <div
        role="tablist"
        aria-label={t('tabs.label')}
        className="bg-surface mb-4 grid grid-cols-3 gap-1 rounded-2xl p-1 md:max-w-lg">
        {LIKES_TABS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`likes-tab-${value}`}
            aria-selected={tab === value}
            aria-controls={`likes-panel-${value}`}
            onClick={() => setTab(value)}
            className={`min-h-11 rounded-xl px-2 text-sm font-semibold ${
              tab === value ? 'bg-background text-foreground shadow-sm' : 'text-muted'
            }`}>
            {t(`tabs.${value}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`likes-panel-${tab}`} aria-labelledby={`likes-tab-${tab}`}>
        {tab === 'taps' ? (
          <TapsList />
        ) : tab === 'views' ? (
          <ProfileViewsSection isPremium={isPremium} />
        ) : (
          renderLikesPanel()
        )}
      </div>
    </>
  );

  function renderLikesPanel() {
    return (
      <>
        {notice ? (
          <p role="status" className="bg-surface mb-4 rounded-2xl p-3 text-sm">
            {notice}
          </p>
        ) : null}

        <section className="mb-6 flex flex-col gap-2">
          <h2 className="font-semibold">{t('matches.title')}</h2>
          {matches.isPending ? null : (matches.data ?? []).length === 0 ? (
            <EmptyState
              illustration={<HeartsIllustration />}
              title={t('matches.emptyTitle')}
              body={t('matches.empty')}
              action={
                <Link href="/discover" className={buttonClassName()}>
                  {t('matches.browse')}
                </Link>
              }
            />
          ) : (
            renderList(matches.data ?? [], t('matches.empty'), t('actions.unmatch'), true)
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">{t('incoming.title')}</h2>
          {isPremium ? (
            renderList(incoming.data ?? [], t('incoming.empty'), t('actions.likeBack'))
          ) : (
            <p className="bg-accent-soft flex items-center gap-3 rounded-2xl p-4 text-sm font-medium">
              <Lock aria-hidden className="text-accent size-5 shrink-0" />
              {t('incoming.premiumOnly')}
            </p>
          )}
        </section>
      </>
    );
  }
}
