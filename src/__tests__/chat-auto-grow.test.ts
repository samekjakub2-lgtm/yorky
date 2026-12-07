import { describe, expect, it } from 'vitest';

import { autoGrowSize } from '@/features/chat/use-auto-grow';

describe('autoGrowSize', () => {
  it('rastie s obsahom bez posúvania', () => {
    expect(autoGrowSize(44, 164)).toEqual({ height: 44, scrollable: false });
    expect(autoGrowSize(116, 164)).toEqual({ height: 116, scrollable: false });
  });

  it('nad maximum sa zastaví a posúva vo vnútri', () => {
    expect(autoGrowSize(400, 164)).toEqual({ height: 164, scrollable: true });
  });

  it('bez max-height (none → NaN) rastie s obsahom', () => {
    expect(autoGrowSize(300, Number.NaN)).toEqual({ height: 300, scrollable: false });
  });
});
