'use client';

import { Camera, CircleCheck, Lock, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, useRef, useState } from 'react';

import { Button } from '@/components/button';
import { Photo } from '@/components/photo';
import { useUploadToFirstAlbum } from '@/features/albums/api';
import { useUserId } from '@/features/auth/user-context';
import { SkipButton } from '@/features/onboarding/skip-button';
import { useMyPhotos, useSignedPhotoUrls, useUploadPhoto } from '@/features/profile/api';
import { MAX_PHOTO_INPUT_BYTES } from '@/features/profile/schemas';

type Target = 'profile' | 'album';
type PhotoError = 'tooLarge' | 'notImage' | 'failed';

function Choice({
  Icon,
  title,
  hint,
  loading,
  disabled,
  onClick,
}: {
  Icon: LucideIcon;
  title: string;
  hint: string;
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={loading}
      className="bg-surface flex min-h-20 items-center gap-4 rounded-3xl p-4 text-left active:opacity-80 disabled:opacity-60">
      <span
        aria-hidden
        className="bg-accent-soft text-accent flex size-12 shrink-0 items-center justify-center rounded-2xl">
        {loading ? (
          <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : (
          <Icon className="size-6" />
        )}
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">{title}</span>
        <span className="text-muted text-sm">{hint}</span>
      </span>
    </button>
  );
}

/** Krok 1: profilová fotka alebo fotka v súkromnom albume. Tvár nie je potrebná. */
export function PhotoStep({ onNext }: { onNext: () => void }) {
  const t = useTranslations('onboarding.steps');
  const userId = useUserId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<Target>('profile');
  const [done, setDone] = useState<Target | null>(null);
  const [error, setError] = useState<PhotoError | null>(null);
  const uploadProfile = useUploadPhoto(userId);
  const uploadAlbum = useUploadToFirstAlbum(userId);
  const photos = useMyPhotos();
  const previewPath = done === 'profile' ? photos.data?.[0]?.storage_path : undefined;
  const urls = useSignedPhotoUrls(previewPath ? [previewPath] : []);
  const previewUrl = previewPath ? urls.data?.get(previewPath) : undefined;
  const busy = uploadProfile.isPending || uploadAlbum.isPending;

  const pick = (next: Target) => {
    setTarget(next);
    inputRef.current?.click();
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // rovnaký súbor sa dá vybrať znova
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('notImage');
    if (file.size > MAX_PHOTO_INPUT_BYTES) return setError('tooLarge');
    setError(null);
    const callbacks = { onSuccess: () => setDone(target), onError: () => setError('failed') };
    if (target === 'profile') uploadProfile.mutate([file], callbacks);
    else uploadAlbum.mutate({ file, title: t('photo.albumName') }, callbacks);
  };

  if (done) {
    return (
      <>
        <div
          role="status"
          className="bg-surface flex items-center gap-4 rounded-3xl p-4 font-semibold">
          {previewUrl ? (
            <span className="aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-2xl">
              <Photo src={previewUrl} alt={t('photo.preview')} />
            </span>
          ) : (
            <CircleCheck aria-hidden className="text-accent size-8 shrink-0" />
          )}
          <p>{done === 'profile' ? t('photo.profileDone') : t('photo.albumDone')}</p>
        </div>
        <Button onClick={onNext}>{t('continue')}</Button>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <Choice
          Icon={Camera}
          title={t('photo.profileAction')}
          hint={t('photo.profileHint')}
          loading={uploadProfile.isPending}
          disabled={busy}
          onClick={() => pick('profile')}
        />
        <Choice
          Icon={Lock}
          title={t('photo.albumAction')}
          hint={t('photo.albumHint')}
          loading={uploadAlbum.isPending}
          disabled={busy}
          onClick={() => pick('album')}
        />
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
      <p className="text-muted text-xs">{t('photo.privacy')}</p>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {t(`photo.errors.${error}`)}
        </p>
      ) : null}
      <SkipButton onClick={onNext} disabled={busy} />
    </>
  );
}
