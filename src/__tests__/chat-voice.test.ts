import { describe, expect, it } from 'vitest';

import {
  chatVoicePath,
  clampVoiceDuration,
  formatVoiceDuration,
  isChatVoicePathFor,
} from '@/features/chat/voice-path';
import { audioFormatOf, pickRecorderMimeType } from '@/lib/platform/audio-recorder';

const CONV = '20000000-0000-4000-8000-0000000000ab';
const ME = '00000000-0000-4000-8000-00000000000a';
const OTHER = '00000000-0000-4000-8000-00000000000b';
const FILE = '40000000-0000-4000-8000-000000000001';

describe('výber formátu nahrávania', () => {
  it('uprednostní MP4/AAC (prehrá ho aj iOS Safari)', () => {
    expect(pickRecorderMimeType(() => true)).toBe('audio/mp4;codecs=mp4a.40.2');
  });

  it('bez MP4 zvolí WebM/Opus (Chrome, Firefox)', () => {
    expect(pickRecorderMimeType((type) => type.startsWith('audio/webm'))).toBe(
      'audio/webm;codecs=opus',
    );
  });

  it('Safari, ktorý pozná iba audio/mp4 bez kodeku', () => {
    expect(pickRecorderMimeType((type) => type === 'audio/mp4')).toBe('audio/mp4');
  });

  it('nič nepodporované alebo výnimka = null', () => {
    expect(pickRecorderMimeType(() => false)).toBeNull();
    expect(
      pickRecorderMimeType(() => {
        throw new Error('x');
      }),
    ).toBeNull();
  });

  it('typ pre Storage je bez kodekov a s príponou', () => {
    expect(audioFormatOf('audio/mp4;codecs=mp4a.40.2')).toEqual({
      mimeType: 'audio/mp4',
      extension: 'm4a',
    });
    expect(audioFormatOf('audio/webm;codecs=opus')).toEqual({
      mimeType: 'audio/webm',
      extension: 'webm',
    });
    expect(audioFormatOf('audio/ogg')).toEqual({ mimeType: 'audio/ogg', extension: 'ogg' });
    expect(audioFormatOf('audio/mpeg')).toBeNull();
    expect(audioFormatOf('')).toBeNull();
  });
});

describe('cesta hlasovky', () => {
  it('má tvar <konverzácia>/<odosielateľ>/<uuid>.<prípona>', () => {
    expect(chatVoicePath(CONV, ME, FILE, 'm4a')).toBe(`${CONV}/${ME}/${FILE}.m4a`);
  });

  it('platí iba pre vlastný priečinok a povolené prípony', () => {
    expect(isChatVoicePathFor(chatVoicePath(CONV, ME, FILE, 'webm'), CONV, ME)).toBe(true);
    expect(isChatVoicePathFor(chatVoicePath(CONV, OTHER, FILE, 'm4a'), CONV, ME)).toBe(false);
    expect(isChatVoicePathFor(chatVoicePath(OTHER, ME, FILE, 'm4a'), CONV, ME)).toBe(false);
    expect(isChatVoicePathFor(chatVoicePath(CONV, ME, FILE, 'mp3'), CONV, ME)).toBe(false);
    expect(isChatVoicePathFor(`${CONV}/${ME}/../${FILE}.m4a`, CONV, ME)).toBe(false);
  });
});

describe('dĺžka hlasovky', () => {
  it('kratšia ako 1 s sa neodošle, dlhšia sa oreže na 60 s', () => {
    expect(clampVoiceDuration(999)).toBeNull();
    expect(clampVoiceDuration(Number.NaN)).toBeNull();
    expect(clampVoiceDuration(1000.4)).toBe(1000);
    expect(clampVoiceDuration(60_250)).toBe(60_000);
  });

  it('formát m:ss', () => {
    expect(formatVoiceDuration(0)).toBe('0:00');
    expect(formatVoiceDuration(7_400)).toBe('0:07');
    expect(formatVoiceDuration(60_000)).toBe('1:00');
  });
});
