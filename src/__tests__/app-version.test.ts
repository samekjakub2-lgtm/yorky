import { describe, expect, it } from 'vitest';

import { APP_VERSION } from '@/config/app-version';

import pkg from '../../package.json';

describe('app-version', () => {
  it('zobrazená verzia zodpovedá package.json (0.5 ↔ 0.5.0)', () => {
    expect(pkg.version.replace(/\.0$/, '')).toBe(APP_VERSION);
  });
});
