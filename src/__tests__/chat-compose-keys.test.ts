import { describe, expect, it } from 'vitest';

import { type ComposeKey, isSendShortcut } from '@/features/chat/compose-keys';

const key = (overrides: Partial<ComposeKey>): ComposeKey => ({
  key: 'Enter',
  shiftKey: false,
  altKey: false,
  isComposing: false,
  keyCode: 13,
  ...overrides,
});

describe('isSendShortcut', () => {
  it('Enter odošle', () => {
    expect(isSendShortcut(key({}))).toBe(true);
  });
  it('Shift+Enter a Alt+Enter sú nový riadok', () => {
    expect(isSendShortcut(key({ shiftKey: true }))).toBe(false);
    expect(isSendShortcut(key({ altKey: true }))).toBe(false);
  });
  it('počas IME skladania neodosiela (aj Safari s keyCode 229)', () => {
    expect(isSendShortcut(key({ isComposing: true }))).toBe(false);
    expect(isSendShortcut(key({ keyCode: 229 }))).toBe(false);
  });
  it('iné klávesy ignoruje', () => {
    expect(isSendShortcut(key({ key: 'a', keyCode: 65 }))).toBe(false);
  });
});
