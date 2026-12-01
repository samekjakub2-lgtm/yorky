import { describe, expect, it } from 'vitest';

import {
  albumCardStatusFromMessage,
  albumPhotoPath,
  AlbumTitleSchema,
  isAlbumPhotoPathFor,
  isAlbumPhotoUnlocked,
  isAlbumUnlocked,
  ShareDurationSchema,
} from '@/features/albums/schemas';
import { assembleExport, type ExportSource } from '@/features/legal/export-data';

const ME = '00000000-0000-4000-8000-00000000000a';
const OTHER = '00000000-0000-4000-8000-00000000000b';
const ALBUM = '40000000-0000-4000-8000-0000000000a1';
const FILE = '50000000-0000-4000-8000-000000000001';

describe('cesta fotky v albume', () => {
  it('má tvar <vlastník>/<album>/<uuid>.jpg', () => {
    expect(albumPhotoPath(ME, ALBUM, FILE)).toBe(`${ME}/${ALBUM}/${FILE}.jpg`);
  });

  it('platí iba pre vlastný priečinok a daný album', () => {
    expect(isAlbumPhotoPathFor(albumPhotoPath(ME, ALBUM, FILE), ME, ALBUM)).toBe(true);
    expect(isAlbumPhotoPathFor(albumPhotoPath(OTHER, ALBUM, FILE), ME, ALBUM)).toBe(false);
    expect(isAlbumPhotoPathFor(albumPhotoPath(ME, OTHER, FILE), ME, ALBUM)).toBe(false);
    expect(isAlbumPhotoPathFor(`${ME}/${ALBUM}/fotka.png`, ME, ALBUM)).toBe(false);
    expect(isAlbumPhotoPathFor(`${ME}/${ALBUM}/../${FILE}.jpg`, ME, ALBUM)).toBe(false);
  });
});

describe('limity albumov (rovnako ako server)', () => {
  it('Free: 1 album, 3 fotky', () => {
    expect([0, 1].map((i) => isAlbumUnlocked(i, false))).toEqual([true, false]);
    expect([2, 3].map((i) => isAlbumPhotoUnlocked(i, false))).toEqual([true, false]);
  });

  it('Prémium: 3 albumy, 6 fotiek', () => {
    expect([2, 3].map((i) => isAlbumUnlocked(i, true))).toEqual([true, false]);
    expect([5, 6].map((i) => isAlbumPhotoUnlocked(i, true))).toEqual([true, false]);
  });

  it('názov 1–40 znakov a iba povolené dĺžky prístupu', () => {
    expect(AlbumTitleSchema.safeParse('  ').success).toBe(false);
    expect(AlbumTitleSchema.safeParse('x'.repeat(41)).success).toBe(false);
    expect(ShareDurationSchema.safeParse('24h').success).toBe(true);
    expect(ShareDurationSchema.safeParse('7d').success).toBe(false);
  });
});

describe('stav karty albumu', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  const card = { album_id: ALBUM, album_revoked_at: null, album_expires_at: null };

  it('aktívna, odobratá, vypršaná', () => {
    expect(albumCardStatusFromMessage(card, now)).toBe('active');
    expect(
      albumCardStatusFromMessage({ ...card, album_revoked_at: '2026-12-01T11:00:00Z' }, now),
    ).toBe('revoked');
    expect(albumCardStatusFromMessage({ ...card, album_id: null }, now)).toBe('revoked');
    expect(
      albumCardStatusFromMessage({ ...card, album_expires_at: '2026-12-01T11:59:00Z' }, now),
    ).toBe('expired');
    expect(
      albumCardStatusFromMessage({ ...card, album_expires_at: '2026-12-01T13:00:00Z' }, now),
    ).toBe('active');
  });
});

describe('GDPR export albumov', () => {
  const source: ExportSource = {
    userId: ME,
    generatedAt: '2026-12-01T10:00:00.000Z',
    account: { email: null, created_at: '2026-11-01T00:00:00Z' },
    profile: null,
    profilePhotos: [],
    consents: [],
    likesSent: [],
    matches: [],
    blocks: [],
    reports: [],
    entitlement: null,
    subscriptions: [],
    pushSubscriptions: [],
    engagement: null,
    conversations: [
      {
        with_display_name: 'B',
        messages: [
          {
            sender_id: ME,
            body: null,
            photo_path: null,
            album_id: ALBUM,
            album_revoked_at: null,
            created_at: '1',
            read_at: null,
          },
        ],
      },
    ],
    albums: [
      {
        title: 'Moje',
        created_at: '0',
        photos: [
          { storage_path: `${ME}/${ALBUM}/b.jpg`, position: 1, created_at: 'b' },
          { storage_path: `${ME}/${ALBUM}/a.jpg`, position: 0, created_at: 'a' },
        ],
        grants: [{ display_name: 'B', granted_at: '1', expires_at: null }],
      },
    ],
    albumAccessReceived: [{ granted_at: '2', expires_at: '3' }],
  };

  it('pribalí vlastné fotky albumov a komu som dal prístup (iba meno)', () => {
    const { json, files } = assembleExport(source);
    expect(files).toEqual([
      { bucket: 'album-photos', path: `${ME}/${ALBUM}/a.jpg`, zipName: 'photos/albums/1/1.jpg' },
      { bucket: 'album-photos', path: `${ME}/${ALBUM}/b.jpg`, zipName: 'photos/albums/1/2.jpg' },
    ]);
    const data = json as {
      private_albums: { access_granted_to: unknown[] }[];
      private_album_access_received: unknown[];
      conversations: { messages: Record<string, unknown>[] }[];
    };
    expect(data.private_albums[0].access_granted_to).toEqual([
      { with: 'B', granted_at: '1', expires_at: null },
    ]);
    expect(data.private_album_access_received).toHaveLength(1);
    expect(data.conversations[0].messages[0].private_album_card).toEqual({ access_revoked: false });
    expect(JSON.stringify(json)).not.toContain(OTHER);
  });
});
