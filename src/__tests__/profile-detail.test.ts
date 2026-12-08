import { describe, expect, it } from 'vitest';

import {
  clearPendingDraft,
  peekPendingDraft,
  setPendingDraft,
} from '@/features/chat/pending-draft';
import { changedFields, draftFromProfile, validateDraft } from '@/features/profile/profile-draft';
import { parsePrompts, PROMPT_KEYS, PromptsSchema } from '@/features/profile/prompts';
import { sharedLookingFor } from '@/features/profile-detail/shared-tags';
import {
  clampOffset,
  fitContain,
  IDENTITY,
  isDoubleTap,
  MAX_SCALE,
  swipeResult,
  toggleZoom,
  zoomAt,
} from '@/lib/gestures/zoom-math';

describe('profilové otázky – schéma', () => {
  it('prijme max. 3 rôzne otázky s orezanou odpoveďou', () => {
    const parsed = PromptsSchema.parse([
      { prompt_key: 'ideal_evening', answer: '  Kino a víno ' },
      { prompt_key: 'first_date', answer: 'Káva' },
    ]);
    expect(parsed[0].answer).toBe('Kino a víno');
  });

  it.each([
    ['4 otázky', PROMPT_KEYS.slice(0, 4).map((prompt_key) => ({ prompt_key, answer: 'a' }))],
    ['neznámy kľúč', [{ prompt_key: 'nope', answer: 'a' }]],
    ['prázdna odpoveď', [{ prompt_key: 'turn_on', answer: '   ' }]],
    ['161 znakov', [{ prompt_key: 'turn_on', answer: 'x'.repeat(161) }]],
    [
      'duplicitný kľúč',
      [
        { prompt_key: 'turn_on', answer: 'a' },
        { prompt_key: 'turn_on', answer: 'b' },
      ],
    ],
    ['iný kľúč v objekte', [{ prompt_key: 'turn_on', answer: 'a', url: 'x' }]],
  ])('odmietne: %s', (_, value) => {
    expect(PromptsSchema.safeParse(value).success).toBe(false);
  });

  it('pri čítaní z DB vynechá neplatné a duplicitné položky', () => {
    expect(
      parsePrompts([
        { prompt_key: 'turn_on', answer: 'a' },
        { prompt_key: 'turn_on', answer: 'b' },
        { prompt_key: 'nope', answer: 'c' },
        'x',
      ]),
    ).toEqual([{ prompt_key: 'turn_on', answer: 'a' }]);
    expect(parsePrompts(null)).toEqual([]);
  });

  it('otázky sú súčasťou konceptu profilu a ukladajú sa iba pri zmene', () => {
    const row = {
      display_name: 'A',
      bio: null,
      height_cm: null,
      weight_kg: null,
      penis_length_cm: null,
      role: null,
      orientation: null,
      looking_for: [],
      prompts: [{ prompt_key: 'first_date', answer: 'Káva' }],
    };
    const base = draftFromProfile(row);
    expect(base.prompts).toEqual(row.prompts);
    const same = { ...base, prompts: [{ prompt_key: 'first_date' as const, answer: 'Káva ' }] };
    expect(changedFields(base, same)).toEqual([]);

    const added = {
      ...base,
      prompts: [...base.prompts, { prompt_key: 'turn_on' as const, answer: ' Úsmev ' }],
    };
    expect(validateDraft(base, added)).toEqual({
      ok: true,
      patch: {
        prompts: [
          { prompt_key: 'first_date', answer: 'Káva' },
          { prompt_key: 'turn_on', answer: 'Úsmev' },
        ],
      },
    });

    const empty = { ...base, prompts: [{ prompt_key: 'turn_on' as const, answer: '' }] };
    expect(validateDraft(base, empty)).toEqual({ ok: false, invalid: ['prompts'] });
  });
});

describe('spoločné štítky „Čo hľadám“', () => {
  it('vráti prienik platných kľúčov (zobrazenie ešte filtruje katalóg)', () => {
    expect([
      ...sharedLookingFor(['chat', 'relationship', 'X!'], ['relationship', 'friends', 'X!']),
    ]).toEqual(['relationship']);
    expect(sharedLookingFor(null, ['chat']).size).toBe(0);
  });
});

describe('predvyplnená správa do chatu', () => {
  it('je iba v pamäti a po vyzdvihnutí zmizne', () => {
    setPendingDraft('c1', 'Ahoj');
    expect(peekPendingDraft('c1')).toBe('Ahoj');
    expect(peekPendingDraft('c2')).toBeUndefined();
    clearPendingDraft('c1');
    expect(peekPendingDraft('c1')).toBeUndefined();
  });
});

describe('lightbox – zoom a gestá', () => {
  const stage = { width: 400, height: 800 };
  // Fotka 3:4 vpísaná do 400 × 800 → 400 × 533.
  const content = fitContain({ width: 900, height: 1200 }, stage);

  it('vpíše fotku do plochy (object-contain)', () => {
    expect(content.width).toBe(400);
    expect(Math.round(content.height)).toBe(533);
  });

  it('dvojitý ťuk priblíži na 2× okolo bodu a druhý vráti 1×', () => {
    const zoomed = toggleZoom(IDENTITY, { x: 100, y: 0 }, content, stage);
    expect(zoomed.scale).toBe(2);
    // Bod pod prstom ostane na mieste: 100 - (100 - 0) * 2 = -100.
    expect(zoomed.x).toBe(-100);
    expect(toggleZoom(zoomed, { x: 0, y: 0 }, content, stage)).toEqual(IDENTITY);
  });

  it('zoom je obmedzený na 1–4× a posun na okraje fotky', () => {
    expect(zoomAt(IDENTITY, 10, { x: 0, y: 0 }, content, stage).scale).toBe(MAX_SCALE);
    expect(zoomAt({ scale: 2, x: 50, y: 0 }, 0.5, { x: 0, y: 0 }, content, stage)).toEqual(
      IDENTITY,
    );
    // Pri 2× je fotka 800 × 1066 → max. posun x 200, y 133.
    const clamped = clampOffset({ scale: 2, x: 999, y: -999 }, content, stage);
    expect(clamped.x).toBe(200);
    expect(Math.round(clamped.y)).toBe(-133);
  });

  it('swipe: ďaleko alebo rýchlo = ďalšia/predchádzajúca, nadol = zatvoriť', () => {
    expect(swipeResult({ x: -120, y: 5 }, 400, 400, 0, 3)).toBe('next');
    expect(swipeResult({ x: 40, y: 0 }, 50, 400, 1, 3)).toBe('prev');
    expect(swipeResult({ x: 40, y: 0 }, 400, 400, 1, 3)).toBe('none');
    expect(swipeResult({ x: -200, y: 0 }, 100, 400, 2, 3)).toBe('none');
    expect(swipeResult({ x: 10, y: 160 }, 300, 400, 0, 3)).toBe('close');
  });

  it('dvojitý ťuk = do 300 ms a blízko seba', () => {
    const first = { at: 1000, point: { x: 0, y: 0 } };
    expect(isDoubleTap(first, 1200, { x: 10, y: 5 })).toBe(true);
    expect(isDoubleTap(first, 1400, { x: 0, y: 0 })).toBe(false);
    expect(isDoubleTap(first, 1100, { x: 80, y: 0 })).toBe(false);
    expect(isDoubleTap(null, 1100, { x: 0, y: 0 })).toBe(false);
  });
});
