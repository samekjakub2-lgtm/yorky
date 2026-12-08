'use client';

import { Camera, RefreshCw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/button';
import { type CameraFacing, captureFrame, startCamera, stopCamera } from '@/lib/platform/camera';

/**
 * Fotoaparát priamo v stránke pre nový príbeh (predvolene zadná kamera, dá sa prepnúť na prednú).
 * Kartu neopúšťa (na Androide by sa fotka z externej appky často stratila), snímka je iba v pamäti
 * a ide cez rovnaké prekódovanie ako fotka z galérie.
 */
export function StoryCamera({
  onCapture,
  onCancel,
  onError,
}: {
  onCapture: (photo: File) => void;
  onCancel: () => void;
  onError: () => void;
}) {
  const t = useTranslations('stories.camera');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<CameraFacing>('environment');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // Callback rodiča cez ref, aby efekt nespúšťal kameru pri každom renderi.
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    startCamera(video, facing).then(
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
  }, [facing]);

  const flip = () => {
    setReady(false);
    setFacing((f) => (f === 'user' ? 'environment' : 'user'));
  };

  const shoot = async () => {
    const video = videoRef.current;
    if (!video || busy) return;
    setBusy(true);
    try {
      const blob = await captureFrame(video);
      stopCamera(streamRef.current, video);
      streamRef.current = null;
      onCapture(new File([blob], 'story.jpg', { type: 'image/jpeg' }));
    } catch {
      onErrorRef.current();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[15rem] overflow-hidden rounded-3xl bg-black">
        <video
          ref={videoRef}
          aria-label={t('preview')}
          autoPlay
          muted
          playsInline
          className={`size-full object-cover ${facing === 'user' ? '-scale-x-100' : ''}`}
        />
        <button
          type="button"
          onClick={flip}
          aria-label={t('flip')}
          className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full bg-black/55 text-white outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
          <RefreshCw aria-hidden className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onCancel}>
          <X aria-hidden className="mr-2 size-5" />
          {t('cancel')}
        </Button>
        <Button onClick={() => void shoot()} disabled={!ready} loading={busy}>
          <Camera aria-hidden className="mr-2 size-5" />
          {t('shoot')}
        </Button>
      </div>
    </div>
  );
}
