import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { DEFAULT_THEME, isTheme, resolveTheme, THEME_COLOR } from '@/features/theme/theme';

describe('téma', () => {
  it('bez cookie je predvolený tmavý režim', () => {
    expect(DEFAULT_THEME).toBe('dark');
    expect(resolveTheme(undefined)).toBe('dark');
  });

  it('platná voľba z cookie vyhráva', () => {
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
  });

  it('neplatná hodnota cookie = tmavý režim', () => {
    expect(resolveTheme('system')).toBe('dark');
    expect(resolveTheme('')).toBe('dark');
    expect(isTheme('LIGHT')).toBe(false);
  });

  it('farba lišty zodpovedá --background v globals.css', () => {
    const css = readFileSync('src/app/globals.css', 'utf8');
    expect(css).toContain(`--background: ${THEME_COLOR.light};`);
    expect(css).toContain(`--background: ${THEME_COLOR.dark};`);
  });

  it('farby sa neriadia systémom, ale triedou na <html>', () => {
    const css = readFileSync('src/app/globals.css', 'utf8');
    expect(css).not.toContain('prefers-color-scheme');
    expect(css).toContain('@custom-variant dark (&:where(.dark, .dark *));');
  });
});
