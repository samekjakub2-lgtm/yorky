'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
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
import { isRateLimited } from '@/lib/query-errors';

/**
 * Detail profilu nad balíčkom (spodný panel) – zásobník kariet ostáva v pamäti. Dáta iba
 * z RPC get_profile; rovnaké sekcie ako samostatná stránka profilu (fotky so zväčšením,
 * otázky, súkromné albumy, menu •••). Otvorenie zapíše návštevu (inkognito = nič).
 */
export function CardDetailSheet({
  userId,
  name,
  onClose,
  onRemoved,
}: {
  userId: string;
  name: string;
  onClose: () => void;
  /** Používateľ profil zablokoval alebo nahlásil – karta má zmiznúť z balíčka. */
  onRemoved: (notice: string | null) => void;
}) {
  const tProfile = useTranslations('discovery.profile');
  const tCommon = useTranslations('common');
  const profile = useProfile(userId);
  const myProfile = useMyProfile();
  const [error, setError] = useState<string>();
  const chat = useProfileChat(userId, setError);
  const albumsId = `albums-${useId().replace(/:/g, '')}`;
  useRecordProfileView(userId, profile.isSuccess && !!profile.data);

  const person = profile.data;

  return (
    <BottomSheet open title={name} closeLabel={tCommon('close')} onClose={onClose}>
      {profile.isPending ? (
        <p className="text-muted">{tCommon('loading')}</p>
      ) : !person ? (
        <p className="text-muted">
          {isRateLimited(profile.error)
            ? tProfile('tooManyOpened')
            : profile.isError
              ? tCommon('errors.generic')
              : tProfile('notFound')}
        </p>
      ) : (
        <div className="flex flex-col gap-3 pb-2">
          <PhotoGallery
            userId={person.id}
            name={person.display_name}
            photoPaths={person.photo_paths}
            embedded
            badge={<AlbumsPhotoBadge userId={person.id} targetId={albumsId} />}
          />
          <ProfileFacts
            person={person}
            headingLevel={2}
            menu={
              <ProfileActionsMenu
                userId={person.id}
                name={person.display_name}
                onBlocked={() => onRemoved(null)}
                onReported={() => onRemoved(tProfile('reported'))}
              />
            }
          />
          {error ? (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {error}
            </p>
          ) : null}
          <ProfileAlbums
            userId={person.id}
            sectionId={albumsId}
            headingLevel={3}
            onOpenChat={() => void chat.message()}
            chatPending={chat.isPending}
          />
          <ProfileTags person={person} myLookingFor={myProfile.data?.looking_for ?? null} />
          {person.bio ? (
            <section className="bg-surface flex flex-col gap-1 rounded-3xl p-4">
              <h3 className="text-sm font-bold">{tProfile('about')}</h3>
              <p className="break-words whitespace-pre-wrap">{person.bio}</p>
            </section>
          ) : null}
          <ProfilePromptCards
            prompts={parsePrompts(person.prompts)}
            onReply={(prompt) => void chat.replyTo(prompt)}
            pending={chat.isPending}
          />
        </div>
      )}
    </BottomSheet>
  );
}
