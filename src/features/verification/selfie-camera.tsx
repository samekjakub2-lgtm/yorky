'use client';

import { Camera, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/button';
import { captureFrame, startCamera, stopCamera } from '@/lib/platform/camera';

/**
 * Predná kamera priamo v stránke – na Androide tak prehliadač neopúšťa kartu a fotka
 * sa nestratí. Náhľad je zrkadlený (ako v zrkadle), uložená snímka nie.
 */
export function SelfieCamera({
  onCapture,
  onCancel,
  onError,
}: {
  onCapture: (photo: File) => void;
  onCancel: () => void;
  onError: () => void;
}) {
  const t = useTranslations('verification');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // Callbacky rodiča meníme cez ref, aby efekt nespúšťal kameru pri každom renderi.
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    startCamera(video, 'user').then(
      (stream) => {
        if (cancelled) return stopCamera(stream, video);
        streamRef.current = stream;
        setReady(true);
      },
      () => {
        if (!cancelled) onErrorRef.current();
      },
    );
    return () => {
      cancelled = true;
      stopCamera(streamRef.current, video);
      streamRef.current = null;
    };
  }, []);

  const shoot = async () => {
    const video = videoRef.current;
    if (!video || busy) return;
    setBusy(true);
    try {
      const blob = await captureFrame(video);
      stopCamera(streamRef.current, video);
      streamRef.current = null;
      onCapture(new File([blob], 'selfie.jpg', { type: 'image/jpeg' }));
    } catch {
      onErrorRef.current();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden rounded-2xl bg-black">
        <video
          ref={videoRef}
          aria-label={t('cameraPreview')}
          autoPlay
          muted
          playsInline
          className="size-full -scale-x-100 object-cover"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onCancel}>
          <X aria-hidden className="mr-2 size-5" />
          {t('cameraCancel')}
        </Button>
        <Button onClick={shoot} disabled={!ready} loading={busy}>
          <Camera aria-hidden className="mr-2 size-5" />
          {t('cameraShoot')}
        </Button>
      </div>
    </div>
  );
}
