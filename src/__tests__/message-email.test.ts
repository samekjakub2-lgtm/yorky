import { describe, expect, it } from 'vitest';

import { tokenFromHash } from '@/features/email/unsubscribe-token';

import { buildMessageEmail, outcomeOf } from '../../supabase/functions/_shared/message-email';

const TOKEN = '11111111-1111-4111-8111-111111111111';
const build = (lang: string | null) =>
  buildMessageEmail({
    email: 'niekto@example.com',
    lang,
    token: TOKEN,
    unsubscribeEndpoint: 'https://example.supabase.co/functions/v1/email-unsubscribe',
  });

describe('e-mail o neprečítanej správe', () => {
  it('je v jazyku príjemcu, inak po slovensky', () => {
    expect(build('sk').text).toContain('Na Yorky máš novú správu.');
    expect(build('cs').text).toContain('Na Yorky máš novou zprávu.');
    expect(build(null).subject).toBe(build('sk').subject);
  });

  it('neobsahuje počet správ, obrázky ani odkaz na konkrétny chat', () => {
    for (const lang of ['sk', 'cs']) {
      const { subject, text, html } = build(lang);
      expect(subject).not.toMatch(/\d/);
      expect(html).not.toContain('<img');
      expect(text + html).not.toMatch(/\/chat\/./);
      expect(text + html).not.toContain('niekto@');
    }
  });

  it('dá sa odhlásiť jedným klikom zo schránky (RFC 8058)', () => {
    expect(build('sk').headers).toEqual({
      'List-Unsubscribe': `<https://example.supabase.co/functions/v1/email-unsubscribe?t=${TOKEN}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });

  it('odkaz v pätičke má kľúč za #, odkiaľ ho stránka prečíta', () => {
    const link = /https:\/\/www\.yorky\.sk\/odhlasit-emaily\S+/.exec(build('cs').text)?.[0] ?? '';
    const url = new URL(link);
    expect(url.search).toBe('');
    expect(tokenFromHash(url.hash)).toBe(TOKEN);
    expect(tokenFromHash('')).toBeNull();
  });

  it('podľa odpovede Resendu rozhodne, či pokračovať', () => {
    expect([200, 409, 422].map(outcomeOf)).toEqual(['done', 'done', 'done']);
    expect([401, 429, 500].map(outcomeOf)).toEqual(['stop', 'stop', 'stop']);
  });
});
