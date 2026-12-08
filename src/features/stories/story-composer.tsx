'use client';

import { Camera, ImagePlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { useCreateStory } from '@/features/stories/api';
import { normalizeCaption, STORY_CAPTION_MAX } from '@/features/stories/schemas';
import { StoryCamera } from '@/features/stories/story-camera';
import { isCameraSupported } from '@/lib/platform/camera';

/** Chyby, ktoré má zmysel ukázať samostatne; ostatné = všeobecná chyba. */
const KNOWN_ERRORS = ['incognito', 'too_many', 'rate_limited', 'decode_failed'] as const;
type KnownError = (typeof KNOWN_ERRORS)[number];
const isKnownError = (value: string): value is KnownError =>
  (KNOWN_ERRORS as readonly string[]).includes(value);

/**
 * Nový príbeh: fotka z galérie alebo z fotoaparátu v stránke (prekóduje sa – bez EXIF/GPS),
 * voliteľný text do 120 znakov, Zdieľať.
 * Náhľad je iba v pamäti (blob URL), nič sa neukladá v zariadení.
 */
export function StoryComposer({
  open,
  userId,
  onClose,
  onShared,
}: {
  open: boolean;
  userId: string | undefined;
  onClose: () => void;
  onShared?: () => void;
}) {
  const t = useTranslations('stories');
  const tCommon = useTranslations('common');
  const create = useCreateStory(userId);
  const inputRef = useRef<HTMLInputElement>(null);
  const captionId = useId();
  const [file, setFile] = useState<File | null>(null);
  // Náhľad iba v pamäti (blob URL); uvoľní sa pri zmene fotky a zatvorení.
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string>();
  const [wasOpen, setWasOpen] = useState(open);
  const [cameraOpen, setCameraOpen] = useState(false);

  // Pri každom otvorení začni načisto.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFile(null);
      setPreview(null);
      setCaption('');
      setError(undefined);
    }
    setCameraOpen(false);
  }

  const applyPhoto = (picked: File) => {
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
    setError(undefined);
  };

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const clean = normalizeCaption(caption) ?? '';
  const tooLong = clean.length > STORY_CAPTION_MAX;

  const onShare = async () => {
    if (!file || tooLong) return;
    setError(undefined);
    try {
      await create.mutateAsync({ file, caption: clean || null });
      onClose();
      onShared?.();
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === 'rate_limited') setError(tCommon('errors.rateLimited'));
      else setError(isKnownError(code) ? t(`errors.${code}`) : t('errors.failed'));
    }
  };

  return (
    <BottomSheet
      open={open}
      title={t('composerTitle')}
      closeLabel={tCommon('close')}
      onClose={onClose}
      footer={
        <Button
          loading={create.isPending}
          disabled={!file || tooLong || cameraOpen}
          onClick={() => void onShare()}>
          {t('share')}
        </Button>
      }>
      <div className="flex flex-col gap-4">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const picked = event.target.files?.[0] ?? null;
            event.target.value = '';
            if (picked) applyPhoto(picked);
          }}
        />
        {cameraOpen ? (
          <StoryCamera
            onCapture={(photo) => {
              setCameraOpen(false);
              applyPhoto(photo);
            }}
            onCancel={() => setCameraOpen(false)}
            onError={() => {
              setCameraOpen(false);
              setError(t('cameraError'));
            }}
          />
        ) : (
          <>
            {/* Voľba zdroja hore – na malom displeji musí byť vidieť bez scrollovania. */}
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant={file ? 'secondary' : 'primary'}
                onClick={() =>
                  // Bez getUserMedia (starý prehliadač) aspoň systémový výber fotky.
                  isCameraSupported() ? setCameraOpen(true) : inputRef.current?.click()
                }>
                <Camera aria-hidden className="mr-2 size-5" />
                {t('takePhoto')}
              </Button>
              <Button variant="secondary" onClick={() => inputRef.current?.click()}>
                <ImagePlus aria-hidden className="mr-2 size-5" />
                {t('fromGallery')}
              </Button>
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              aria-label={file ? t('changePhoto') : t('pickPhoto')}
              className={`bg-surface relative mx-auto flex w-full max-w-[15rem] ${preview ? 'aspect-[9/16]' : 'aspect-[4/3]'} items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-black/10 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:border-white/15`}>
              {preview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="" className="size-full object-cover" />
                  {clean ? (
                    <span className="absolute inset-x-3 bottom-3 rounded-2xl bg-black/55 px-3 py-2 text-center text-sm font-semibold break-words text-white">
                      {clean}
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="text-muted flex flex-col items-center gap-2 px-6 text-center text-sm font-semibold">
                  <ImagePlus aria-hidden className="text-accent size-8" />
                  {t('pickPhoto')}
                </span>
              )}
            </button>
          </>
        )}

        <div className="flex flex-col gap-1">
          <label htmlFor={captionId} className="text-sm font-semibold">
            {t('captionLabel')}
          </label>
          <textarea
            id={captionId}
            rows={2}
            value={caption}
            maxLength={STORY_CAPTION_MAX + 20}
            placeholder={t('captionPlaceholder')}
            onChange={(event) => setCaption(event.target.value)}
            className="bg-surface min-h-12 w-full resize-none rounded-2xl px-4 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          />
          <p
            className={`self-end text-xs ${tooLong ? 'text-red-600' : 'text-muted'}`}
            aria-live="polite">
            {t('counter', { count: clean.length, max: STORY_CAPTION_MAX })}
          </p>
        </div>

        <p className="text-muted text-xs leading-relaxed">{t('privacyHint')}</p>
        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
