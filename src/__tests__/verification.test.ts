import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import sk from '../../messages/sk.json';
import {
  GESTURES,
  isSelfiePathFor,
  parseGesture,
  parseRejectionCode,
  REJECTION_CODES,
  RejectSchema,
  SelfiePathSchema,
  selfiePath,
} from '@/features/verification/schemas';

const ME = '00000000-0000-0000-0000-00000000000a';
const OTHER = '00000000-0000-0000-0000-00000000000b';
const FILE = '80000000-0000-0000-0000-0000000000a1';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20261201123019_profile_verification.sql'),
  'utf8',
);

describe('overenie profilu – cesty k selfie', () => {
  it('vlastná cesta prejde, cudzia a iný tvar nie', () => {
    expect(isSelfiePathFor(ME, selfiePath(ME, FILE))).toBe(true);
    expect(isSelfiePathFor(ME, selfiePath(OTHER, FILE))).toBe(false);
    expect(isSelfiePathFor(ME, `${ME}/selfie.png`)).toBe(false);
    expect(isSelfiePathFor(ME, `${ME}/../${OTHER}/${FILE}.jpg`)).toBe(false);
  });

  it('Zod schéma odmietne cestu mimo tvaru <uuid>/<uuid>.jpg', () => {
    expect(SelfiePathSchema.safeParse(selfiePath(ME, FILE)).success).toBe(true);
    expect(SelfiePathSchema.safeParse(`${ME}/${FILE}.jpg/x`).success).toBe(false);
    expect(SelfiePathSchema.safeParse('profile-photos/x.jpg').success).toBe(false);
  });
});

describe('overenie profilu – gestá a dôvody', () => {
  it('zoznam gest sedí s migráciou', () => {
    const sql = migration.match(/select array\[([^\]]+)\]::text\[\]/)?.[1] ?? '';
    const codes = [...sql.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(codes).toEqual([...GESTURES]);
  });

  it('dôvody zamietnutia sedia s migráciou', () => {
    for (const code of REJECTION_CODES) expect(migration).toContain(`'${code}'`);
  });

  it('každé gesto a dôvod má preklad', () => {
    for (const g of GESTURES) {
      expect(sk.verification.gestures[g].title).toBeTruthy();
      expect(sk.verification.gestures[g].hint).toBeTruthy();
    }
    for (const c of REJECTION_CODES) expect(sk.verification.rejection[c]).toBeTruthy();
  });

  it('neznáme hodnoty z DB sa ignorujú', () => {
    expect(parseGesture('wave')).toBe('wave');
    expect(parseGesture('hack')).toBeNull();
    expect(parseRejectionCode('other')).toBe('other');
    expect(parseRejectionCode(null)).toBeNull();
  });

  it('„Iný dôvod“ vyžaduje text, ostatné nie', () => {
    const requestId = '80000000-0000-4000-8000-0000000000a1';
    expect(RejectSchema.safeParse({ requestId, code: 'other' }).success).toBe(false);
    expect(RejectSchema.safeParse({ requestId, code: 'other', reason: 'Rozmazané' }).success).toBe(
      true,
    );
    expect(RejectSchema.safeParse({ requestId, code: 'unclear_gesture' }).success).toBe(true);
    expect(
      RejectSchema.safeParse({ requestId, code: 'unclear_gesture', reason: 'x'.repeat(201) })
        .success,
    ).toBe(false);
  });
});
