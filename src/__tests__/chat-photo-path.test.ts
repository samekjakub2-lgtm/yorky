import { describe, expect, it } from 'vitest';

import { chatPhotoPath, isChatPhotoPathFor } from '@/features/chat/photo-path';

const CONV = '20000000-0000-4000-8000-0000000000ab';
const ME = '00000000-0000-4000-8000-00000000000a';
const OTHER = '00000000-0000-4000-8000-00000000000b';
const FILE = '30000000-0000-4000-8000-000000000001';

describe('cesta fotky v chate', () => {
  it('má tvar <konverzácia>/<odosielateľ>/<uuid>.jpg', () => {
    expect(chatPhotoPath(CONV, ME, FILE)).toBe(`${CONV}/${ME}/${FILE}.jpg`);
  });

  it('platí iba pre vlastný priečinok v danej konverzácii', () => {
    expect(isChatPhotoPathFor(chatPhotoPath(CONV, ME, FILE), CONV, ME)).toBe(true);
    expect(isChatPhotoPathFor(chatPhotoPath(CONV, OTHER, FILE), CONV, ME)).toBe(false);
    expect(isChatPhotoPathFor(chatPhotoPath(OTHER, ME, FILE), CONV, ME)).toBe(false);
  });

  it('odmietne iné prípony, podpriečinky a „..“', () => {
    expect(isChatPhotoPathFor(`${CONV}/${ME}/${FILE}.png`, CONV, ME)).toBe(false);
    expect(isChatPhotoPathFor(`${CONV}/${ME}/x/${FILE}.jpg`, CONV, ME)).toBe(false);
    expect(isChatPhotoPathFor(`${CONV}/${ME}/../${FILE}.jpg`, CONV, ME)).toBe(false);
  });
});

describe('cesta jednorazovej fotky', () => {
  it('leží v podpriečinku once/ a overuje sa oddelene od bežnej', () => {
    const once = chatPhotoPath(CONV, ME, FILE, true);
    expect(once).toBe(`${CONV}/${ME}/once/${FILE}.jpg`);
    expect(isChatPhotoPathFor(once, CONV, ME, true)).toBe(true);
    expect(isChatPhotoPathFor(once, CONV, ME)).toBe(false);
    expect(isChatPhotoPathFor(chatPhotoPath(CONV, ME, FILE), CONV, ME, true)).toBe(false);
    expect(isChatPhotoPathFor(chatPhotoPath(CONV, OTHER, FILE, true), CONV, ME, true)).toBe(false);
  });
});
