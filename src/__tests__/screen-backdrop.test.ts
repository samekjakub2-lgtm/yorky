import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { type BackdropVariant, ScreenBackdrop } from '@/components/screen-backdrop';

const VARIANTS: BackdropVariant[] = [
  'nearby',
  'swipe',
  'likes',
  'chats',
  'conversation',
  'profile',
  'person',
  'settings',
  'welcome',
];

describe('ScreenBackdrop', () => {
  it.each(VARIANTS)('%s je dekorácia bez inline štýlov a externých zdrojov', (variant) => {
    const html = renderToStaticMarkup(createElement(ScreenBackdrop, { variant }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(`bd-screen-${variant}`);
    // Prísna CSP zablokuje atribút style; pozadie nesmie nič sťahovať.
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toMatch(/https?:|<image|<img/);
    // Ľahké SVG – žiadne stovky prvkov.
    expect(html.length).toBeLessThan(8000);
  });

  it('mimo appky ide cez celú plochu, v appke začína za bočnou navigáciou', () => {
    expect(renderToStaticMarkup(createElement(ScreenBackdrop, { variant: 'nearby' }))).toContain(
      'lg:left-64',
    );
    expect(
      renderToStaticMarkup(createElement(ScreenBackdrop, { variant: 'welcome', inApp: false })),
    ).not.toContain('lg:left-64');
  });
});
