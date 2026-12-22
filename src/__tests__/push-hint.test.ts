import { describe, expect, it } from 'vitest';

import { canShowPushPrompt, nextPushHint, parsePushHint } from '@/features/push/push-hint';
import { onSent, signalSent } from '@/features/push/prompt-signal';
import { isIosDevice } from '@/lib/platform/push';

const NOW = Date.parse('2026-12-22T10:00:00Z');
const DAY = 24 * 60 * 60_000;

describe('výzva na upozornenia', () => {
  it('prvýkrát sa smie ukázať', () => {
    expect(canShowPushPrompt(parsePushHint(undefined), NOW)).toBe(true);
  });

  it('po „Teraz nie“ najskôr o 14 dní, po druhom odmietnutí nikdy', () => {
    const first = nextPushHint(null, NOW);
    expect(first).toBe('1.2026-12-22');
    const hint = parsePushHint(first);
    expect(canShowPushPrompt(hint, NOW + 13 * DAY)).toBe(false);
    expect(canShowPushPrompt(hint, NOW + 14 * DAY)).toBe(true);

    const second = parsePushHint(nextPushHint(hint, NOW + 14 * DAY));
    expect(second?.dismissals).toBe(2);
    expect(canShowPushPrompt(second, NOW + 1000 * DAY)).toBe(false);
  });

  it('poškodená cookie sa berie ako žiadna', () => {
    for (const value of ['', 'x', '1', '0.2026-12-22', '1.2026-99-99', '1.2026-12-22;x']) {
      expect(parsePushHint(value), value).toBeNull();
    }
  });

  it('signál dostane iba prihlásený poslucháč', () => {
    let count = 0;
    const stop = onSent(() => (count += 1));
    signalSent();
    stop();
    signalSent();
    expect(count).toBe(1);
  });
});

describe('isIosDevice', () => {
  const MAC =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
  it('rozpozná iPhone a iPad, ktorý sa hlási ako Mac', () => {
    expect(isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5)).toBe(true);
    expect(isIosDevice(MAC, 5)).toBe(true);
  });
  it('Mac a Android nie sú iOS', () => {
    expect(isIosDevice(MAC, 0)).toBe(false);
    expect(isIosDevice('Mozilla/5.0 (Linux; Android 16)', 5)).toBe(false);
  });
});
