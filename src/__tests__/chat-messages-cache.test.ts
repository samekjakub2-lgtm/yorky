import { describe, expect, it } from 'vitest';

import {
  type ChatMessage,
  chronological,
  type MessagesData,
  olderThanFilter,
  toMessagePage,
  upsertMessage,
} from '@/features/chat/messages-cache';

const SENDER = '00000000-0000-4000-8000-00000000000a';

function msg(n: number, extra: Partial<ChatMessage> = {}): ChatMessage {
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  return {
    id,
    sender_id: SENDER,
    body: `správa ${n}`,
    photo_path: null,
    album_id: null,
    album_expires_at: null,
    album_revoked_at: null,
    view_once: false,
    view_once_opened_at: null,
    deleted_at: null,
    voice_path: null,
    voice_duration_ms: null,
    album_request_status: null,
    created_at: new Date(Date.UTC(2026, 10, 30, 12, 0, n)).toISOString(),
    read_at: null,
    ...extra,
  };
}

/** n správ od najnovšej (ako ich vracia server). */
function newestFirst(from: number, to: number): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (let i = to; i >= from; i--) out.push(msg(i));
  return out;
}

function data(...pages: ChatMessage[][]): MessagesData {
  return {
    pages: pages.map((messages) => ({ messages, nextCursor: null })),
    pageParams: pages.map(() => null),
  };
}

describe('toMessagePage', () => {
  it('pri limit + 1 riadkoch vráti 50 správ a kurzor na najstaršiu', () => {
    const page = toMessagePage(newestFirst(1, 51), 50);
    expect(page.messages).toHaveLength(50);
    expect(page.nextCursor).toEqual({ id: msg(2).id, created_at: msg(2).created_at });
  });

  it('bez nadbytočného riadku už ďalšia stránka nie je', () => {
    const page = toMessagePage(newestFirst(1, 12), 50);
    expect(page.messages).toHaveLength(12);
    expect(page.nextCursor).toBeNull();
  });
});

describe('olderThanFilter', () => {
  it('porovnáva (created_at, id) a čas dáva do úvodzoviek', () => {
    const m = msg(5);
    expect(olderThanFilter(m)).toBe(
      `created_at.lt."${m.created_at}",and(created_at.eq."${m.created_at}",id.lt.${m.id})`,
    );
  });
});

describe('upsertMessage', () => {
  it('novú správu vloží na začiatok prvej (najnovšej) stránky', () => {
    const result = upsertMessage(data(newestFirst(3, 4), newestFirst(1, 2)), msg(5));
    expect(chronological(result).map((m) => m.body)).toEqual([
      'správa 1',
      'správa 2',
      'správa 3',
      'správa 4',
      'správa 5',
    ]);
  });

  it('existujúcu správu iba prepíše (read_at) aj na staršej stránke', () => {
    const read = { ...msg(1), read_at: '2026-11-30T13:00:00.000Z' };
    const result = upsertMessage(data(newestFirst(3, 4), newestFirst(1, 2)), read);
    const all = chronological(result);
    expect(all).toHaveLength(4);
    expect(all[0]?.read_at).toBe(read.read_at);
  });

  it('tá istá správa z odoslania aj z Realtime sa nezdvojí', () => {
    const once = upsertMessage(data(newestFirst(1, 2)), msg(3));
    const twice = upsertMessage(once, msg(3));
    expect(chronological(twice)).toHaveLength(3);
  });

  it('oneskorená staršia správa sa zaradí podľa času', () => {
    const result = upsertMessage(data([msg(4), msg(2)]), msg(3));
    expect(chronological(result).map((m) => m.body)).toEqual(['správa 2', 'správa 3', 'správa 4']);
  });

  it('bez načítaných dát nič nevytvorí', () => {
    expect(upsertMessage(undefined, msg(1))).toBeUndefined();
  });
});
