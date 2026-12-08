import { describe, expect, it } from 'vitest';

import cs from '../../messages/cs.json';
import sk from '../../messages/sk.json';
import {
  hasCurrentConsents,
  LEGAL_VALUES,
  OPERATOR,
  PRIVACY_VERSION,
  PROCESSORS,
  TERMS_VERSION,
} from '@/config/legal';
import { assembleExport, type ExportSource } from '@/features/legal/export-data';
import { ConsentInputSchema } from '@/features/legal/schemas';

const ME = '00000000-0000-0000-0000-00000000000a';
const OTHER = '00000000-0000-0000-0000-00000000000b';

describe('právna konfigurácia', () => {
  it('verzie dokumentov majú formát dátumu, ktorý prijme DB', () => {
    for (const v of [TERMS_VERSION, PRIVACY_VERSION]) expect(v).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('chýbajúce údaje prevádzkovateľa sú zreteľne označené', () => {
    for (const value of Object.values(OPERATOR)) expect(value.trim()).not.toBe('');
  });

  it('každý sprostredkovateľ a miesto má preklad v SK aj CZ', () => {
    for (const p of PROCESSORS) {
      for (const lang of [sk, cs]) {
        expect(lang.legalPrivacy.processors[p.key]).toBeTruthy();
        expect(lang.legalPrivacy.locations[p.location]).toBeTruthy();
      }
    }
  });

  it('právne texty používajú iba známe premenné', () => {
    const known = new Set(Object.keys(LEGAL_VALUES));
    const texts = JSON.stringify([sk.legalTerms, sk.legalPrivacy, sk.legalContact]);
    for (const [, name] of texts.matchAll(/\{(\w+)\}/g)) expect(known, name).toContain(name);
  });
});

describe('súhlasy', () => {
  const current = [
    { kind: 'age_18', version: TERMS_VERSION },
    { kind: 'terms', version: TERMS_VERSION },
    { kind: 'privacy', version: PRIVACY_VERSION },
    { kind: 'sensitive_data', version: PRIVACY_VERSION },
  ];

  it('stačia súhlasy k aktuálnym verziám', () => {
    expect(hasCurrentConsents(current)).toBe(true);
  });

  it('chýbajúci alebo starý súhlas vyžiada nový', () => {
    expect(hasCurrentConsents([])).toBe(false);
    expect(hasCurrentConsents(current.filter((c) => c.kind !== 'sensitive_data'))).toBe(false);
    expect(
      hasCurrentConsents(
        current.map((c) => (c.kind === 'terms' ? { ...c, version: '2000-01-01' } : c)),
      ),
    ).toBe(false);
  });

  it('server prijme iba oba súhlasy naraz', () => {
    expect(ConsentInputSchema.safeParse({ age_18: true, sensitive_data: true }).success).toBe(true);
    expect(ConsentInputSchema.safeParse({ age_18: true, sensitive_data: false }).success).toBe(
      false,
    );
    expect(ConsentInputSchema.safeParse({ age_18: 'true', sensitive_data: true }).success).toBe(
      false,
    );
    expect(ConsentInputSchema.safeParse({}).success).toBe(false);
  });
});

describe('GDPR export', () => {
  const source: ExportSource = {
    userId: ME,
    generatedAt: '2026-12-01T10:00:00.000Z',
    account: { email: 'a@example.com', created_at: '2026-11-01T00:00:00Z' },
    profile: { id: ME, display_name: 'A', orientation: 'gay' },
    profilePhotos: [
      { storage_path: `${ME}/b.webp`, position: 1, created_at: 'x' },
      { storage_path: `${ME}/a.jpg`, position: 0, created_at: 'y' },
    ],
    consents: [],
    likesSent: [],
    profilePasses: [{ created_at: '6', expires_at: '7' }],
    matches: [{ display_name: 'B', matched_at: 'z' }],
    blocks: [],
    reports: [],
    entitlement: null,
    subscriptions: [],
    pushSubscriptions: [],
    engagement: {
      taps_sent: [{ type: 'wave', created_at: '4', to_display_name: 'B' }],
      taps_received: [],
      profile_views_made: [{ viewed_at: '5', display_name: 'B' }],
      profile_views_received_count: 3,
    },
    conversations: [
      {
        with_display_name: 'B',
        messages: [
          { sender_id: ME, body: 'ahoj', photo_path: null, created_at: '1', read_at: null },
          {
            sender_id: OTHER,
            body: null,
            photo_path: `c/${OTHER}/p.jpg`,
            created_at: '2',
            read_at: null,
          },
          {
            sender_id: ME,
            body: null,
            photo_path: `c/${ME}/q.jpg`,
            created_at: '3',
            read_at: null,
          },
        ],
      },
    ],
  };

  it('obsahuje iba vlastné fotky – profilové a odoslané v chate', () => {
    const { files } = assembleExport(source);
    expect(files).toEqual([
      { bucket: 'profile-photos', path: `${ME}/a.jpg`, zipName: 'photos/profile/1.jpg' },
      { bucket: 'profile-photos', path: `${ME}/b.webp`, zipName: 'photos/profile/2.webp' },
      { bucket: 'chat-photos', path: `c/${ME}/q.jpg`, zipName: 'photos/chat/1.jpg' },
    ]);
  });

  it('profil obsahuje hmotnosť a dĺžku penisu (aj nevyplnené)', () => {
    const { json } = assembleExport({
      ...source,
      profile: { ...source.profile, weight_kg: 75, penis_length_cm: null },
    });
    expect((json as { profile: Record<string, unknown> }).profile).toMatchObject({
      weight_kg: 75,
      penis_length_cm: null,
    });
  });

  it('profil obsahuje profilové otázky s odpoveďami', () => {
    const prompts = [{ prompt_key: 'ideal_evening', answer: 'Kino a víno' }];
    const { json } = assembleExport({ ...source, profile: { ...source.profile, prompts } });
    expect((json as { profile: Record<string, unknown> }).profile).toMatchObject({ prompts });
  });

  it('druhú stranu uvádza iba menom, bez ID, a neobsahuje polohu', () => {
    const { json } = assembleExport(source);
    const text = JSON.stringify(json);
    expect(text).not.toContain(OTHER);
    expect(text).not.toContain(ME);
    expect(text).not.toMatch(/"lat"|"lng"|latitude|longitude/);
    const conv = (
      json as {
        conversations: { with: string; messages: { from: string; photo: string | null }[] }[];
      }
    ).conversations[0];
    expect(conv.with).toBe('B');
    expect(conv.messages.map((m) => [m.from, m.photo])).toEqual([
      ['me', null],
      ['them', 'not_included'],
      ['me', 'photos/chat/1.jpg'],
    ]);
  });

  it('obsahuje žmurknutia a návštevy, z návštev môjho profilu iba počet', () => {
    const { json } = assembleExport(source);
    expect((json as { engagement: unknown }).engagement).toEqual({
      taps_sent: [{ type: 'wave', created_at: '4', to_display_name: 'B' }],
      taps_received: [],
      profile_views_made: [{ viewed_at: '5', display_name: 'B' }],
      profile_views_received_count: 3,
    });
  });

  it('archív a zmazané chaty: iba moje odoslané správy, bez ID a bez súborov', () => {
    const CONV = '60000000-0000-0000-0000-0000000000ab';
    const { json, files } = assembleExport({
      ...source,
      conversations: [{ ...source.conversations[0]!, archived: true }],
      deletedChatMessages: [
        {
          conversation_id: CONV,
          with_display_name: 'C',
          cleared_at: '9',
          created_at: '7',
          body: 'ahoj',
          has_photo: false,
          has_voice: false,
          deleted_at: null,
        },
        {
          conversation_id: CONV,
          with_display_name: 'C',
          cleared_at: '9',
          created_at: '8',
          body: null,
          has_photo: true,
          has_voice: false,
          deleted_at: null,
        },
      ],
    });
    const data = json as {
      conversations: { archived?: boolean }[];
      deleted_chats: unknown[];
    };
    expect(data.conversations[0]?.archived).toBe(true);
    expect(data.deleted_chats).toEqual([
      {
        with: 'C',
        deleted_for_me_at: '9',
        my_sent_messages: [
          { text: 'ahoj', sent_at: '7' },
          { text: null, photo: 'not_included', sent_at: '8' },
        ],
      },
    ]);
    expect(JSON.stringify(json)).not.toContain(CONV);
    expect(files.filter((f) => f.bucket === 'chat-photos')).toHaveLength(1);
  });

  it('preskočené profily iba s časom, bez ID druhej strany', () => {
    const { json } = assembleExport(source);
    expect((json as { profile_passes: unknown }).profile_passes).toEqual([
      { created_at: '6', expires_at: '7' },
    ]);
  });
});
