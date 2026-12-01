import { z } from '@/lib/zod';

/** Ako často najviac posielame „píše“ počas písania. */
export const TYPING_SEND_INTERVAL_MS = 2000;
/** Po koľkých ms bez novej udalosti indikátor „Píše…“ zmizne. */
export const TYPING_TIMEOUT_MS = 4000;

/** Payload Broadcastu – iba áno/nie, žiadne meno ani ID (CLAUDE.md, pravidlo 7). */
export const TypingPayloadSchema = z.object({ typing: z.boolean() });
export type TypingPayload = z.infer<typeof TypingPayloadSchema>;

export type TypingSender = { typing: () => void; stop: () => void };

/** Odosielanie s obmedzením: „píše“ najviac raz za interval, „nepíše“ iba ak sme písali. */
export function createTypingSender(
  send: (typing: boolean) => void,
  now: () => number = Date.now,
  intervalMs = TYPING_SEND_INTERVAL_MS,
): TypingSender {
  let active = false;
  let lastSentAt = 0;
  return {
    typing() {
      const t = now();
      if (active && t - lastSentAt < intervalMs) return;
      active = true;
      lastSentAt = t;
      send(true);
    },
    stop() {
      if (!active) return;
      active = false;
      lastSentAt = 0;
      send(false);
    },
  };
}

export type TypingReceiver = {
  receive: (typing: boolean) => void;
  reset: () => void;
  dispose: () => void;
};

/** Príjem s automatickým skrytím po `timeoutMs` nečinnosti. */
export function createTypingReceiver(
  onChange: (typing: boolean) => void,
  timeoutMs = TYPING_TIMEOUT_MS,
): TypingReceiver {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return {
    receive(typing) {
      clear();
      onChange(typing);
      if (typing) {
        timer = setTimeout(() => {
          timer = null;
          onChange(false);
        }, timeoutMs);
      }
    },
    reset() {
      clear();
      onChange(false);
    },
    dispose: clear,
  };
}
