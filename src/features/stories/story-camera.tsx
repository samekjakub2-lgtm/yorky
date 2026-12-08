'use client';

import { RefreshCw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { type CameraFacing, captureFrame, startCamera, stopCamera } from '@/lib/platform/camera';

/**
 * Fotoaparát priamo v stránke pre nový príbeh na celú obrazovku (vlastný modálny `<dialog>` nad
 * panelom Nový príbeh), spúšť dole pod palcom – nič sa neposúva. Predvolene zadná kamera.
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
  const dialogRef = useRef<HTMLDialogElement>(null);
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
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    // Štart až v ďalšom tiku: dvojitý efekt (StrictMode) ani rýchle prepínanie nespustí dva
    // streamy naraz – ich play() by sa navzájom prerušili (AbortError).
    const timer = setTimeout(() => {
      startCamera(video, facing, { wide: true }).then(
        (stream) => {
          if (cancelled) return stopCamera(stream, video.srcObject === stream ? video : null);
          streamRef.current = stream;
          setReady(true);
        },
        () => {
          if (!cancelled) onErrorRef.current();
        },
      );
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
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
    <dialog
      ref={dialogRef}
      aria-label={t('preview')}
      onCancel={(event) => {
        // Esc / systémové späť: zavri cez rodiča (ten komponent odmountuje a vypne kameru).
        event.preventDefault();
        onCancel();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-white backdrop:bg-black">
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        // Predná kamera celá (object-contain): fotka = presne to, čo vidíš, bez orezania a priblíženia.
        className={`absolute inset-0 size-full ${facing === 'user' ? '-scale-x-100 object-contain' : 'object-cover'}`}
      />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCancel}
          aria-label={t('cancel')}
          className="flex size-12 items-center justify-center rounded-full bg-black/45 outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X aria-hidden className="size-6" />
        </button>
        <button
          type="button"
          onClick={flip}
          aria-label={t('flip')}
          className="flex size-12 items-center justify-center rounded-full bg-black/45 outline-none focus-visible:ring-2 focus-visible:ring-white">
          <RefreshCw aria-hidden className="size-6" />
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-center pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => void shoot()}
          disabled={!ready || busy}
          aria-label={t('shoot')}
          className="flex size-20 items-center justify-center rounded-full border-4 border-white outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent)] disabled:opacity-50">
          <span className="block size-16 rounded-full bg-white transition-transform active:scale-90" />
        </button>
      </div>
    </dialog>
  );
}
