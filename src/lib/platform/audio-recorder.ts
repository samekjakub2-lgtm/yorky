/**
 * Nahrávanie hlasu cez MediaRecorder (CLAUDE.md – API prehliadača iba cez src/lib/platform,
 * aby sa dalo neskôr nahradiť Capacitor pluginom).
 *
 * Nahrávka žije iba v pamäti (Blob) – nikdy v localStorage, IndexedDB ani v cache service
 * workera. Mikrofón sa po skončení alebo zrušení hneď vypne (stop všetkých stôp), aby
 * na telefóne nesvietil indikátor nahrávania.
 */

/** Formáty v poradí preferencie: MP4/AAC prehrá každý prehliadač vrátane iOS Safari. */
export const RECORDER_MIME_PREFERENCE = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/webm',
  'audio/ogg',
] as const;

export type AudioFormat = { mimeType: 'audio/mp4' | 'audio/webm' | 'audio/ogg'; extension: string };

const FORMATS: Record<AudioFormat['mimeType'], string> = {
  'audio/mp4': 'm4a',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
};

/** Prvý formát, ktorý prehliadač vie nahrať; null = MediaRecorder nepodporuje nič z toho. */
export function pickRecorderMimeType(isTypeSupported: (type: string) => boolean): string | null {
  for (const type of RECORDER_MIME_PREFERENCE) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      // Niektoré prehliadače hádžu pri neznámom kodeku – skúsime ďalší.
    }
  }
  return null;
}

/** Typ súboru pre Storage (bez kodekov) a prípona; null = nepovolený formát. */
export function audioFormatOf(mimeType: string): AudioFormat | null {
  const base = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  return base in FORMATS
    ? {
        mimeType: base as AudioFormat['mimeType'],
        extension: FORMATS[base as AudioFormat['mimeType']],
      }
    : null;
}

export type RecordingErrorCode = 'unsupported' | 'permissionDenied' | 'noMicrophone' | 'failed';

export class RecordingError extends Error {
  constructor(public readonly code: RecordingErrorCode) {
    super(code);
  }
}

export type Recording = { blob: Blob; format: AudioFormat; durationMs: number };

export type ActiveRecording = {
  /** Ukončí nahrávanie a vráti nahrávku. */
  stop: () => Promise<Recording>;
  /** Zahodí nahrávku a vypne mikrofón. */
  cancel: () => void;
};

export function isAudioRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

/** Spustí nahrávanie (pri prvom použití sa prehliadač opýta na povolenie mikrofónu). */
export async function startAudioRecording(): Promise<ActiveRecording> {
  if (!isAudioRecordingSupported()) throw new RecordingError('unsupported');
  const requested = pickRecorderMimeType((type) => MediaRecorder.isTypeSupported(type));
  if (!requested) throw new RecordingError('unsupported');

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      throw new RecordingError('permissionDenied');
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      throw new RecordingError('noMicrophone');
    }
    throw new RecordingError('failed');
  }

  const release = () => stream.getTracks().forEach((track) => track.stop());

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: requested, audioBitsPerSecond: 48_000 });
  } catch {
    release();
    throw new RecordingError('unsupported');
  }

  const chunks: Blob[] = [];
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });
  const startedAt = performance.now();
  recorder.start();

  return {
    stop: () =>
      new Promise<Recording>((resolve, reject) => {
        const durationMs = Math.round(performance.now() - startedAt);
        recorder.addEventListener(
          'stop',
          () => {
            release();
            // Skutočný typ určuje prehliadač (napr. Safari vráti audio/mp4 bez kodekov).
            const format = audioFormatOf(recorder.mimeType || requested);
            if (!format || chunks.length === 0) {
              reject(new RecordingError('failed'));
              return;
            }
            resolve({ blob: new Blob(chunks, { type: format.mimeType }), format, durationMs });
          },
          { once: true },
        );
        if (recorder.state === 'inactive') {
          release();
          reject(new RecordingError('failed'));
          return;
        }
        recorder.stop();
      }),
    cancel: () => {
      if (recorder.state !== 'inactive') recorder.stop();
      chunks.length = 0;
      release();
    },
  };
}
