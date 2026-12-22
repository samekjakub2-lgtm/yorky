'use client';

import { ChevronLeft, Heart, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/button';
import { useUserId } from '@/features/auth/user-context';
import { useToggleLike } from '@/features/likes/api';
import { useMyProfile, useProfile } from '@/features/profile/api';
import { parsePrompts } from '@/features/profile/prompts';
import { PhotoGallery } from '@/features/profile-detail/photo-gallery';
import { ProfileActionsMenu } from '@/features/profile-detail/profile-actions-menu';
import { AlbumsPhotoBadge, ProfileAlbums } from '@/features/profile-detail/profile-albums';
import { ProfileFacts } from '@/features/profile-detail/profile-facts';
import { ProfilePromptCards } from '@/features/profile-detail/profile-prompts';
import { ProfileTags } from '@/features/profile-detail/profile-tags';
import { useProfileChat } from '@/features/profile-detail/use-profile-chat';
import { useRecordProfileView } from '@/features/profile-views/api';
import { TapButtons } from '@/features/taps/tap-buttons';
import { isRateLimited } from '@/lib/query-errors';

/**
 * Detail cudzieho profilu. Dáta iba z RPC `get_profile` – verejné polia (meno, vek, popis,
 * telesné údaje, fotky, profilové otázky) a pásmo vzdialenosti; nikdy poloha. Súkromné albumy
 * z RPC `get_profile_albums` (bez prístupu iba počet fotiek) hneď pod menom a údajmi. Obsah je rozdelený do kariet; Nahlásiť/Blokovať v menu •••.
 */
export function PublicProfileView({
  userId,
  embedded = false,
}: {
  userId: string;
  /**
   * Vložený náhľad (Profil → Náhľad profilu): bez odkazu späť a bez desktopového rozloženia
   * na dva stĺpce – obsah je presne ten istý, aký server (get_profile) vydá ostatným.
   */
  embedded?: boolean;
}) {
  const t = useTranslations('discovery');
  const tProfile = useTranslations('discovery.profile');
  const tCommon = useTranslations('common');
  const tTaps = useTranslations('taps');
  const router = useRouter();
  const myId = useUserId();
  const profile = useProfile(userId);
  // Vlastný profil (RLS) – iba na porovnanie spoločných štítkov „Čo hľadám“.
  const myProfile = useMyProfile();
  const like = useToggleLike();
  const [notice, setNotice] = useState<string>();
  const chat = useProfileChat(userId, setNotice);
  const albumsId = `albums-${useId().replace(/:/g, '')}`;
  // Návštevu zapíše server až po úspešnom načítaní cudzieho profilu (inkognito = nič).
  useRecordProfileView(userId, profile.isSuccess && !!profile.data && userId !== myId);

  // Späť tam, odkiaľ používateľ prišiel (Okolie, chat, žmurknutia…); priamo otvorený
  // odkaz bez histórie vedie do Okolia.
  const backLink = embedded ? null : (
    <Link
      href="/discover"
      onClick={(event) => {
        if (window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
      aria-label={tProfile('back')}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm">
      <ChevronLeft aria-hidden className="size-6" />
    </Link>
  );

  if (profile.isPending) {
    return <p className="text-muted pt-6">{tCommon('loading')}</p>;
  }

  // Už načítaný profil ostane zobrazený, aj keď jeho obnova zlyhá (napr. na limite).
  if (!profile.data) {
    return (
      <div className="flex flex-col gap-4 pt-6">
        <p className="text-muted">
          {isRateLimited(profile.error)
            ? tProfile('tooManyOpened')
            : profile.isError
              ? tCommon('errors.generic')
              : tProfile('notFound')}
        </p>
        <Link href="/discover" className="text-accent min-h-11 font-semibold">
          {tProfile('back')}
        </Link>
      </div>
    );
  }

  const person = profile.data;
  const liked = like.isLiked(person.id);
  const isMe = person.id === myId;
  const prompts = parsePrompts(person.prompts);

  const onLike = async () => {
    try {
      const matchId = await like.toggle(person.id);
      if (matchId) setNotice(tProfile('match', { name: person.display_name }));
    } catch {
      setNotice(tCommon('errors.generic'));
    }
  };

  return (
    <article
      className={
        embedded
          ? 'flex flex-col gap-4'
          : 'flex flex-col gap-4 pb-28 md:pb-24 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-10 lg:pt-8 lg:pb-8'
      }>
      {/* Fotky: listovanie prstom, náhľady pod fotkou, zväčšenie na celú obrazovku. */}
      <div
        className={
          embedded
            ? undefined
            : 'md:mx-auto md:mt-6 md:w-full md:max-w-md lg:sticky lg:top-8 lg:mt-0 lg:max-w-none'
        }>
        <PhotoGallery
          userId={person.id}
          name={person.display_name}
          photoPaths={person.photo_paths}
          embedded={embedded}
          overlay={backLink}
          badge={<AlbumsPhotoBadge userId={person.id} targetId={albumsId} />}
        />
      </div>

      {/* Na desktope pravý stĺpec vedľa fotiek; na mobile iba pokračuje pod nimi. */}
      <div className="flex flex-col gap-3">
        <ProfileFacts
          person={person}
          menu={
            isMe ? null : (
              <ProfileActionsMenu
                userId={person.id}
                name={person.display_name}
                onBlocked={() => router.replace('/discover')}
                onReported={() => setNotice(tProfile('reported'))}
              />
            )
          }
        />

        {notice ? (
          <p
            role="status"
            className="bg-accent-soft text-accent rounded-2xl px-4 py-3 text-sm font-semibold">
            {notice}
          </p>
        ) : null}

        <ProfileAlbums
          userId={person.id}
          isMe={isMe}
          sectionId={albumsId}
          onOpenChat={isMe ? undefined : () => void chat.message()}
          chatPending={chat.isPending}
        />

        <ProfileTags
          person={person}
          myLookingFor={isMe ? null : (myProfile.data?.looking_for ?? null)}
        />

        {person.bio ? (
          <section className="bg-surface flex flex-col gap-1 rounded-3xl p-4">
            <h2 className="text-sm font-bold">{tProfile('about')}</h2>
            <p className="break-words whitespace-pre-wrap">{person.bio}</p>
          </section>
        ) : null}

        <ProfilePromptCards
          prompts={prompts}
          onReply={isMe ? undefined : (prompt) => void chat.replyTo(prompt)}
          pending={chat.isPending}
        />

        {isMe ? null : (
          <section className="bg-surface flex flex-col gap-2 rounded-3xl p-4">
            <h2 className="text-sm font-bold">{tTaps('title')}</h2>
            <TapButtons userId={person.id} canTap={person.can_tap} onNotice={setNotice} compact />
            {person.can_tap ? null : <p className="text-muted text-xs">{tTaps('alreadyTapped')}</p>}
          </section>
        )}

        {isMe ? null : (
          <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom))] z-10 px-4 md:bottom-6 md:left-20 lg:static lg:order-first lg:px-0">
            <div className="mx-auto flex max-w-md gap-2 lg:mx-0">
              <button
                type="button"
                onClick={() => void onLike()}
                disabled={like.isPending(person.id)}
                aria-pressed={liked}
                aria-label={liked ? t('liked') : t('like')}
                className="bg-surface flex size-12 shrink-0 items-center justify-center rounded-2xl shadow-lg disabled:opacity-50">
                <Heart
                  aria-hidden
                  className={`size-6 ${liked ? 'fill-accent text-accent' : ''}`}
                  strokeWidth={2.4}
                />
              </button>
              <Button
                className="shadow-lg"
                loading={chat.isPending}
                onClick={() => void chat.message()}>
                <MessageCircle aria-hidden className="mr-2 size-5" />
                {tProfile('message')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
