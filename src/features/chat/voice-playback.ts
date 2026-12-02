/**
 * Naraz hrá iba jedna hlasovka: spustenie novej (alebo nahrávania) pozastaví predchádzajúcu.
 * Iba odkaz na prvok v pamäti – nič sa neukladá.
 */
let active: HTMLAudioElement | null = null;

export function claimVoicePlayback(audio: HTMLAudioElement): void {
  if (active && active !== audio) active.pause();
  active = audio;
}

export function releaseVoicePlayback(audio: HTMLAudioElement): void {
  if (active === audio) active = null;
}

export function pauseActiveVoice(): void {
  active?.pause();
}
