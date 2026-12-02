'use client';

import { Camera, ChevronLeft, ImageUp, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';

import { Button, buttonClassName } from '@/components/button';
import { PageHeader } from '@/components/page-header';
import { VerifiedBadge } from '@/components/verified-badge';
import { useUserId } from '@/features/auth/user-context';
import {
  useBeginVerification,
  useCancelVerification,
  useSubmitVerification,
  useVerificationStatus,
  type VerificationMutationError,
} from '@/features/verification/api';
import { SelfieCamera } from '@/features/verification/selfie-camera';
import {
  GESTURE_EMOJI,
  type Gesture,
  SELFIE_MAX_INPUT_BYTES,
} from '@/features/verification/schemas';
import { isCameraSupported } from '@/lib/platform/camera';

type LocalError = 'notImage' | 'tooLarge' | 'camera';

/** Chyby z mutácií → kľúč prekladu v `verification.errors`. */
type ErrorKey =
  'photo_required' | 'already' | 'expired' | 'rate_limited' | 'decode_failed' | 'failed';

function errorKey(error: VerificationMutationError | null): ErrorKey | null {
  if (!error) return null;
  switch (error.code) {
    case 'photo_required':
    case 'already':
    case 'expired':
    case 'rate_limited':
    case 'decode_failed':
      return error.code;
    default:
      return 'failed';
  }
}

export function VerifyView() {
  const t = useTranslations('verification');
  const format = useFormatter();
  const userId = useUserId();
  const status = useVerificationStatus();
  const begin = useBeginVerification();
  const submit = useSubmitVerification(userId);
  const cancel = useCancelVerification();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  // Náhľad iba v pamäti (object URL); pri zmene a odchode sa uvoľní – fotka sa nikam neukladá.
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [localError, setLocalError] = useState<LocalError | null>(null);
  const pickedUrl = useRef<string | null>(null);

  const replacePicked = (next: File | null) => {
    if (pickedUrl.current) URL.revokeObjectURL(pickedUrl.current);
    const url = next ? URL.createObjectURL(next) : null;
    pickedUrl.current = url;
    setPicked(next && url ? { file: next, url } : null);
  };

  useEffect(
    () => () => {
      if (pickedUrl.current) URL.revokeObjectURL(pickedUrl.current);
    },
    [],
  );

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setLocalError('notImage');
    if (file.size > SELFIE_MAX_INPUT_BYTES) return setLocalError('tooLarge');
    setLocalError(null);
    submit.reset();
    replacePicked(file);
  };

  // Kamera v stránke (getUserMedia); natívny `capture` iba ako záloha pre prehliadače bez nej.
  const openCamera = () => {
    if (!isCameraSupported()) return cameraRef.current?.click();
    setLocalError(null);
    submit.reset();
    setCameraOpen(true);
  };

  const onCaptured = (photo: File) => {
    setCameraOpen(false);
    replacePicked(photo);
  };

  const onCameraError = () => {
    setCameraOpen(false);
    setLocalError('camera');
  };

  const onSubmit = () => {
    if (!picked || !consent) return;
    submit.mutate(picked.file, { onSuccess: () => replacePicked(null) });
  };

  const data = status.data;
  const gesture: Gesture | null = begin.data ?? data?.challenge ?? null;
  const request = data?.request ?? null;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium' });
  const mutationError = errorKey(submit.error ?? begin.error ?? cancel.error);

  return (
    <div className="mb-8 flex flex-col gap-6">
      <PageHeader title={t('title')}>
        <Link
          href="/profile"
          aria-label={t('back')}
          className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-full">
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
      </PageHeader>

      <p className="bg-accent-soft flex gap-3 rounded-2xl p-4 text-sm">
        <ShieldCheck aria-hidden className="text-accent size-5 shrink-0" />
        <span>{t('privacyNote')}</span>
      </p>

      {status.isPending ? (
        <p className="text-muted">{t('loading')}</p>
      ) : status.isError || !data ? (
        <p role="alert" className="text-sm text-red-600">
          {t('errors.failed')}
        </p>
      ) : data.isVerified ? (
        <section className="bg-surface flex flex-col items-center gap-3 rounded-2xl p-6 text-center">
          <VerifiedBadge label={t('badge')} size="lg" />
          <h2 className="text-lg font-semibold">{t('verifiedTitle')}</h2>
          <p className="text-muted text-sm">
            {data.verifiedAt
              ? t('verifiedSince', { date: date(data.verifiedAt) })
              : t('verifiedBody')}
          </p>
          <p className="text-muted text-sm">{t('verifiedKeep')}</p>
        </section>
      ) : request?.status === 'pending' ? (
        <section className="bg-surface flex flex-col gap-3 rounded-2xl p-4">
          <h2 className="text-lg font-semibold">{t('pendingTitle')}</h2>
          <p className="text-muted text-sm">
            {t('pendingBody', { date: date(request.createdAt) })}
          </p>
          <Button variant="secondary" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            {t('cancel')}
          </Button>
          <p className="text-muted text-xs">{t('cancelHint')}</p>
        </section>
      ) : !data.hasPhotos ? (
        <section className="bg-surface flex flex-col gap-3 rounded-2xl p-4">
          <p>{t('photoRequired')}</p>
          <Link href="/profile" className={buttonClassName('secondary')}>
            {t('addPhoto')}
          </Link>
        </section>
      ) : (
        <>
          {request?.status === 'rejected' ? (
            <section
              role="status"
              className="flex flex-col gap-1 rounded-2xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
              <p className="font-semibold">{t('rejectedTitle')}</p>
              <p>
                {request.rejectionCode
                  ? t(`rejection.${request.rejectionCode}`)
                  : t('rejection.other')}
                {request.rejectionReason ? ` – ${request.rejectionReason}` : null}
              </p>
              <p>{t('rejectedRetry')}</p>
            </section>
          ) : request?.status === 'expired' ? (
            <p role="status" className="bg-surface rounded-2xl p-4 text-sm">
              {t('expiredNote')}
            </p>
          ) : null}

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{t('howTitle')}</h2>
            <ol className="text-muted list-decimal pl-5 text-sm">
              <li>{t('how1')}</li>
              <li>{t('how2')}</li>
              <li>{t('how3')}</li>
            </ol>
          </section>

          {gesture ? (
            <section
              aria-labelledby="gesture-title"
              className="bg-surface flex flex-col items-center gap-2 rounded-2xl p-6 text-center">
              <h2 id="gesture-title" className="text-muted text-sm font-semibold">
                {t('gestureTitle')}
              </h2>
              <span aria-hidden className="text-6xl leading-none">
                {GESTURE_EMOJI[gesture]}
              </span>
              <p className="text-xl font-bold">{t(`gestures.${gesture}.title`)}</p>
              <p className="text-muted text-sm">{t(`gestures.${gesture}.hint`)}</p>
              <p className="text-muted text-xs">{t('gestureValidity')}</p>
            </section>
          ) : (
            <Button loading={begin.isPending} onClick={() => begin.mutate()}>
              {t('start')}
            </Button>
          )}

          {gesture ? (
            <section className="flex flex-col gap-3">
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="user"
                className="hidden"
                onChange={onFile}
              />
              <input
                ref={galleryRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onFile}
              />
              {cameraOpen ? (
                <SelfieCamera
                  onCapture={onCaptured}
                  onCancel={() => setCameraOpen(false)}
                  onError={onCameraError}
                />
              ) : picked ? (
                <div className="bg-surface mx-auto aspect-[3/4] w-2/3 overflow-hidden rounded-2xl">
                  {/* eslint-disable-next-line @next/next/no-img-element -- lokálny náhľad (object URL) */}
                  <img src={picked.url} alt={t('previewAlt')} className="size-full object-cover" />
                </div>
              ) : null}
              <div className={cameraOpen ? 'hidden' : 'grid grid-cols-2 gap-3'}>
                <Button variant="secondary" onClick={openCamera}>
                  <Camera aria-hidden className="mr-2 size-5" />
                  {picked ? t('retake') : t('takePhoto')}
                </Button>
                <Button variant="secondary" onClick={() => galleryRef.current?.click()}>
                  <ImageUp aria-hidden className="mr-2 size-5" />
                  {t('upload')}
                </Button>
              </div>
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="accent-accent mt-0.5 size-5 shrink-0"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  {t.rich('consent', {
                    link: (chunks) => (
                      <Link href="/sukromie" className="underline">
                        {chunks}
                      </Link>
                    ),
                  })}
                </span>
              </label>
              <Button onClick={onSubmit} loading={submit.isPending} disabled={!picked || !consent}>
                {t('submit')}
              </Button>
            </section>
          ) : null}
        </>
      )}

      {localError ? (
        <p role="alert" className="text-sm text-red-600">
          {t(`errors.${localError}`)}
        </p>
      ) : mutationError ? (
        <p role="alert" className="text-sm text-red-600">
          {t(`errors.${mutationError}`)}
        </p>
      ) : null}
    </div>
  );
}
