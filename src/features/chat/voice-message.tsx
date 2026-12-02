'use client';

import { Pause, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { useChatVoice } from '@/features/chat/api';
import { useObjectUrl } from '@/features/chat/use-object-url';
import { formatVoiceDuration } from '@/features/chat/voice-path';
import { claimVoicePlayback, releaseVoicePlayback } from '@/features/chat/voice-playback';

/**
 * Bublina hlasovky: Prehrať/Pauza, posuvník priebehu a dĺžka. Súbor sa stiahne až keď je
 * bublina na obrazovke (aby ťuk na Prehrať spustil zvuk hneď – iOS inak gesto „zabudne“)
 * a prehráva sa z blob: adresy. Dĺžku berieme zo servera – WebM z MediaRecorder ju
 * v hlavičke často nemá.
 */
export function VoiceMessage({
  path,
  durationMs,
  mine,
}: {
  path: string;
  durationMs: number;
  mine: boolean;
}) {
  const t = useTranslations('chat.voice');
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [wantsPlay, setWantsPlay] = useState(false);
  const voice = useChatVoice(path, visible || wantsPlay);
  const src = useObjectUrl(voice.data ?? null);
  const [playing, setPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [unplayable, setUnplayable] = useState(false);

  // Stiahni až keď je bublina (takmer) na obrazovke.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Priebeh cez ref (CSP: žiadny atribút style z Reactu).
  useEffect(() => {
    const ratio = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;
    if (progressRef.current) progressRef.current.style.width = `${ratio * 100}%`;
  }, [positionMs, durationMs]);

  const play = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    claimVoicePlayback(audio);
    try {
      await audio.play();
    } catch (e) {
      // NotAllowedError = prehliadač chce nové gesto (ťuk znova); ostatné = nepodporovaný formát.
      if (!(e instanceof DOMException && e.name === 'NotAllowedError')) setUnplayable(true);
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
        releaseVoicePlayback(audio);
      }
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      return;
    }
    if (!src) {
      setWantsPlay(true);
      return;
    }
    void play();
  };

  const failed = voice.isError || unplayable;
  const loading = wantsPlay && !src && !voice.isError;

  return (
    <div
      ref={containerRef}
      className={`flex w-64 max-w-[80vw] items-center gap-2 rounded-2xl py-1.5 pr-3 pl-1.5 ${
        mine ? 'bg-brand text-on-brand' : 'bg-surface'
      }`}>
      <button
        type="button"
        onClick={toggle}
        disabled={failed}
        aria-label={playing ? t('pause') : t('play')}
        aria-busy={loading}
        className={`flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50 ${
          mine ? 'bg-white/20' : 'bg-background'
        }`}>
        {loading ? (
          <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : playing ? (
          <Pause aria-hidden className="size-5" />
        ) : (
          <Play aria-hidden className="size-5" />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {failed ? (
          <span className="text-xs">
            {voice.isError ? t('errors.loadFailed') : t('errors.unplayable')}
          </span>
        ) : (
          <span
            aria-hidden
            className={`relative h-1.5 overflow-hidden rounded-full ${mine ? 'bg-white/30' : 'bg-black/10'}`}>
            <span
              ref={progressRef}
              className={`absolute inset-y-0 left-0 w-0 rounded-full ${mine ? 'bg-white' : 'bg-[var(--accent)]'}`}
            />
          </span>
        )}
        <span className="text-xs tabular-nums opacity-80">
          <span className="sr-only">{t('label')} </span>
          {formatVoiceDuration(playing || positionMs > 0 ? positionMs : durationMs)}
        </span>
      </div>
      {/* Bez controls – ovládanie je vlastné; src iba blob: adresa v pamäti. */}
      <audio
        ref={audioRef}
        src={src ?? undefined}
        preload="auto"
        onCanPlay={() => {
          // Ťuk pred stiahnutím → prehrať hneď, ako je súbor pripravený.
          if (!wantsPlay) return;
          setWantsPlay(false);
          void play();
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setPositionMs(0);
        }}
        onTimeUpdate={(event) => setPositionMs(event.currentTarget.currentTime * 1000)}
        onError={() => {
          if (src) setUnplayable(true);
        }}
      />
    </div>
  );
}
