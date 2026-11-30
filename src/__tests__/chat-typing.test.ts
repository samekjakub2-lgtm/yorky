import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createTypingReceiver,
  createTypingSender,
  TYPING_TIMEOUT_MS,
  TypingPayloadSchema,
} from '@/features/chat/typing';

describe('odosielanie „Píše…“', () => {
  it('posiela najviac raz za 2 s a „nepíše“ iba ak písal', () => {
    let now = 0;
    const sent: boolean[] = [];
    const sender = createTypingSender(
      (t) => sent.push(t),
      () => now,
    );

    sender.stop();
    expect(sent).toEqual([]);

    sender.typing();
    now = 500;
    sender.typing();
    now = 1900;
    sender.typing();
    expect(sent).toEqual([true]);

    now = 2100;
    sender.typing();
    expect(sent).toEqual([true, true]);

    sender.stop();
    sender.stop();
    expect(sent).toEqual([true, true, false]);
  });
});

describe('príjem „Píše…“', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('zmizne po 4 s nečinnosti a nová udalosť časovač predĺži', () => {
    const states: boolean[] = [];
    const receiver = createTypingReceiver((t) => states.push(t));

    receiver.receive(true);
    vi.advanceTimersByTime(TYPING_TIMEOUT_MS - 1000);
    receiver.receive(true);
    vi.advanceTimersByTime(TYPING_TIMEOUT_MS - 1);
    expect(states.at(-1)).toBe(true);

    vi.advanceTimersByTime(1);
    expect(states.at(-1)).toBe(false);
  });

  it('„nepíše“ alebo reset skryje indikátor hneď', () => {
    const states: boolean[] = [];
    const receiver = createTypingReceiver((t) => states.push(t));
    receiver.receive(true);
    receiver.receive(false);
    expect(states).toEqual([true, false]);

    receiver.receive(true);
    receiver.reset();
    vi.advanceTimersByTime(TYPING_TIMEOUT_MS * 2);
    expect(states).toEqual([true, false, true, false]);
  });
});

describe('payload', () => {
  it('pripúšťa iba { typing: boolean } bez ďalších údajov', () => {
    expect(TypingPayloadSchema.safeParse({ typing: true }).success).toBe(true);
    expect(TypingPayloadSchema.parse({ typing: false, name: 'X' })).toEqual({ typing: false });
    expect(TypingPayloadSchema.safeParse({ typing: 'yes' }).success).toBe(false);
  });
});
