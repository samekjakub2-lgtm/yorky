import { expect, test } from '@playwright/test';

// Prísna CSP s nonce (src/lib/security/csp.ts) + ostatné bezpečnostné hlavičky (next.config.ts).
const PAGES = ['/', '/cs', '/sign-in', '/sprievodca', '/podmienky', '/odhlasit-emaily'];

function nonceOf(csp: string): string | undefined {
  return /'nonce-([^']+)'/.exec(csp)?.[1];
}

test.describe('bezpečnostné hlavičky', () => {
  for (const path of PAGES) {
    test(`${path}: prísna CSP a ostatné hlavičky`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.ok(), path).toBe(true);
      const headers = response.headers();
      const csp = headers['content-security-policy'] ?? '';

      expect(csp).toContain("default-src 'self'");
      expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'(;|$)/);
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain('unsafe-eval');
      expect(csp).not.toContain('unsafe-inline');
      expect(csp).not.toMatch(/(^|\s)\*|\s(https?|wss?):(\s|;|$)/);

      // Nonce z hlavičky musí byť na skriptoch v HTML (pridáva ho Next.js).
      const nonce = nonceOf(csp);
      expect(nonce).toBeTruthy();
      const html = await response.text();
      const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
      expect(scripts.length).toBeGreaterThan(0);
      for (const tag of scripts) {
        if (tag.includes('application/ld+json')) continue;
        expect(tag, tag).toContain(`nonce="${nonce}"`);
      }
      expect(html).not.toMatch(/<[a-z][^>]*\sstyle="/i);

      expect(headers['strict-transport-security']).toContain('max-age=63072000');
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers['permissions-policy']).toContain('geolocation=(self)');
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['x-frame-options']).toBe('DENY');
    });
  }

  test('nonce sa mení pri každej požiadavke', async ({ request }) => {
    const first = nonceOf(
      (await request.get('/sign-in')).headers()['content-security-policy'] ?? '',
    );
    const second = nonceOf(
      (await request.get('/sign-in')).headers()['content-security-policy'] ?? '',
    );
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);
  });

  for (const path of PAGES) {
    test(`${path}: žiadne porušenie CSP v prehliadači`, async ({ page }) => {
      const violations: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) {
          violations.push(msg.text());
        }
      });
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          console.error(`Content Security Policy: ${event.violatedDirective} ${event.blockedURI}`);
        });
      });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(violations).toEqual([]);
    });
  }
});
