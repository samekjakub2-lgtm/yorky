import { describe, expect, it } from 'vitest';

import { parseLikesTab } from '@/features/likes/tabs';
import { normalizeStatusText, SetStatusSchema } from '@/features/status/schemas';
import { SendTapSchema } from '@/features/taps/schemas';

describe('status Práve teraz', () => {
  it('prijme predvoľbu alebo vlastný text na 2 alebo 4 h', () => {
    expect(SetStatusSchema.safeParse({ preset: 'drinks', hours: 2 }).success).toBe(true);
    expect(SetStatusSchema.safeParse({ text: 'Len pokec', hours: 4 }).success).toBe(true);
  });

  it('odmietne iné trvanie, neznámu predvoľbu a príliš dlhý alebo prázdny text', () => {
    expect(SetStatusSchema.safeParse({ preset: 'drinks', hours: 3 }).success).toBe(false);
    expect(SetStatusSchema.safeParse({ preset: 'party', hours: 2 }).success).toBe(false);
    expect(SetStatusSchema.safeParse({ text: 'x'.repeat(61), hours: 2 }).success).toBe(false);
    expect(SetStatusSchema.safeParse({ text: '   ', hours: 2 }).success).toBe(false);
  });

  it('text oreže a zlúči medzery aj zalomenia (rovnako ako server)', () => {
    expect(normalizeStatusText('  Len \n  pokec ')).toBe('Len pokec');
    const parsed = SetStatusSchema.safeParse({ text: ' a\tb ', hours: 2 });
    expect(parsed.success && parsed.data.text).toBe('a b');
  });
});

describe('žmurknutia', () => {
  it('pozná iba tri typy a platné ID', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(SendTapSchema.safeParse({ userId: id, type: 'wave' }).success).toBe(true);
    expect(SendTapSchema.safeParse({ userId: id, type: 'kiss' }).success).toBe(false);
    expect(SendTapSchema.safeParse({ userId: 'x', type: 'fire' }).success).toBe(false);
  });

  it('push odkaz /likes?tab=taps otvorí záložku žmurknutí, neznáma záložka = lajky', () => {
    expect(parseLikesTab('taps')).toBe('taps');
    expect(parseLikesTab(['views'])).toBe('views');
    expect(parseLikesTab('admin')).toBe('likes');
    expect(parseLikesTab(undefined)).toBe('likes');
  });
});
