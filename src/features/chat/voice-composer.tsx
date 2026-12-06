'use client';

import { Mic, Send, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { useSendVoice } from '@/features/chat/api';
import { pauseActiveVoice } from '@/features/chat/voice-playback';
import { clampVoiceDuration, formatVoiceDuration, VOICE_MAX_MS } from '@/features/chat/voice-path';
import {
  type ActiveRecording,
  type Recording,
  RecordingError,
  type RecordingErrorCode,
  startAudioRecording,
} from '@/lib/platform/audio-recorder';

type VoiceError = RecordingErrorCode | 'tooShort' | 'rateLimited' | 'tooLarge';

type State =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'recording'; startedAt: number }
  | { kind: 'ready'; recording: Recording };

/**
 * Tlačidlo mikrofónu + lišta nahrávania (ťuk = štart, potom Zrušiť / Odoslať). Po 60 s
 * sa nahrávanie samo zastaví a čaká na odoslanie. Lišta prekryje riadok so vstupom,
 * aby sa ovládala palcom v spodnej časti obrazovky.
 */
export function VoiceComposer({
  conversationId,
  userId,
  disabled,
  onStart,
}: {
  conversationId: string;
  userId: string;
  disabled: boolean;
  /** Napr. vypnúť „Píše…“ – nahrávanie ho zámerne neposiela. */
  onStart?: () => void;
}) {
  const t = useTranslations('chat.voice');
  const send = useSendVoice(conversationId, userId);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [error, setError] = useState<VoiceError | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const activeRef = useRef<ActiveRecording | null>(null);

  // Odchod z obrazovky → mikrofón hneď vypnúť a nahrávku zahodiť.
  useEffect(() => () => activeRef.current?.cancel(), []);

  /** Zastaví nahrávanie; príliš krátku alebo chybnú nahrávku zahodí a ukáže chybu. */
  const stopActive = async (): Promise<Recording | null> => {
    const active = activeRef.current;
    if (!active) return null;
    activeRef.current = null;
    try {
      const recording = await active.stop();
      const durationMs = clampVoiceDuration(recording.durationMs);
      if (durationMs === null) {
        setState({ kind: 'idle' });
        setError('tooShort');
        return null;
      }
      const ready = { ...recording, durationMs };
      setState({ kind: 'ready', recording: ready });
      return ready;
    } catch {
      setState({ kind: 'idle' });
      setError('failed');
      return null;
    }
  };

  // Časovač nahrávania + automatické zastavenie po 60 s.
  const recordingStartedAt = state.kind === 'recording' ? state.startedAt : null;
  useEffect(() => {
    if (recordingStartedAt === null) return;
    const tick = () => {
      const ms = performance.now() - recordingStartedAt;
      setElapsed(Math.min(ms, VOICE_MAX_MS));
      if (ms >= VOICE_MAX_MS) void stopActive();
    };
    const interval = window.setInterval(tick, 200);
    return () => window.clearInterval(interval);
  }, [recordingStartedAt]);

  const start = async () => {
    setError(null);
    send.reset();
    pauseActiveVoice();
    onStart?.();
    setState({ kind: 'starting' });
    try {
      activeRef.current = await startAudioRecording();
      setElapsed(0);
      setState({ kind: 'recording', startedAt: performance.now() });
    } catch (e) {
      setState({ kind: 'idle' });
      setError(e instanceof RecordingError ? e.code : 'failed');
    }
  };

  const cancel = () => {
    activeRef.current?.cancel();
    activeRef.current = null;
    send.reset();
    setState({ kind: 'idle' });
  };

  const onSend = async () => {
    const recording = state.kind === 'ready' ? state.recording : await stopActive();
    if (recording) sendRecording(recording);
  };

  const sendRecording = (recording: Recording) => {
    send.mutate(recording, {
      onSuccess: () => setState({ kind: 'idle' }),
      onError: (e) => {
        if (e.code === 'rateLimited' || e.code === 'tooLarge') {
          setState({ kind: 'idle' });
          setError(e.code);
        }
      },
    });
  };

  const active = state.kind === 'recording' || state.kind === 'ready';
  const shownMs = state.kind === 'ready' ? state.recording.durationMs : elapsed;

  return (
    <>
      <button
        type="button"
        onClick={() => void start()}
        disabled={disabled || state.kind !== 'idle'}
        aria-label={t('record')}
        aria-busy={state.kind === 'starting'}
        className="bg-brand text-on-brand flex size-11 shrink-0 items-center justify-center rounded-2xl disabled:opacity-50">
        {state.kind === 'starting' ? (
          <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : (
          <Mic aria-hidden className="size-5" />
        )}
      </button>

      {error && !active ? (
        <p role="alert" className="order-first basis-full text-sm text-red-600">
          {t(`errors.${error}`)}
        </p>
      ) : null}

      {active ? (
        <div
          role="group"
          aria-label={t('recordingLabel')}
          className="bg-surface absolute inset-0 z-10 flex flex-col justify-center gap-1 rounded-2xl px-4 py-2">
          {send.isError && send.error.code === 'failed' ? (
            <p role="alert" className="text-sm text-red-600">
              {t('errors.sendFailed')}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cancel}
              disabled={send.isPending}
              aria-label={t('cancel')}
              className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-2xl disabled:opacity-50">
              <Trash2 aria-hidden className="size-5" />
            </button>
            <div className="bg-surface flex min-h-11 flex-1 items-center gap-2 rounded-2xl px-4">
              {state.kind === 'recording' ? (
                <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-red-600" />
              ) : null}
              <span className="text-sm font-semibold tabular-nums" aria-live="off">
                {formatVoiceDuration(shownMs)} / {formatVoiceDuration(VOICE_MAX_MS)}
              </span>
              <span className="text-muted truncate text-xs">
                {state.kind === 'recording' ? t('recording') : t('ready')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onSend()}
              disabled={send.isPending}
              aria-busy={send.isPending}
              aria-label={send.isPending ? t('sending') : t('send')}
              className="bg-brand text-on-brand flex size-11 shrink-0 items-center justify-center rounded-2xl disabled:opacity-50">
              {send.isPending ? (
                <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <Send aria-hidden className="size-5" />
              )}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
