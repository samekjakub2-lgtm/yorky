import { describe, expect, it } from 'vitest';

import { buildCsp, createNonce } from '@/lib/security/csp';

const SUPABASE = 'https://uywulupiovvzofbcrocj.supabase.co';
const NONCE = 'dGVzdC1ub25jZS0xMjM0NQ==';

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .filter((tokens) => tokens[0])
      .map(([name = '', ...values]) => [name, values]),
  );
}

describe('buildCsp – produkcia', () => {
  const csp = buildCsp({ nonce: NONCE, supabaseUrl: SUPABASE });
  const d = directives(csp);

  it('obsahuje všetky požadované direktívy', () => {
    expect(d.get('default-src')).toEqual(["'self'"]);
    expect(d.get('script-src')).toEqual(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'"]);
    expect(d.get('style-src')).toEqual(["'self'", `'nonce-${NONCE}'`]);
    expect(d.get('img-src')).toEqual(["'self'", 'data:', 'blob:', SUPABASE]);
    expect(d.get('font-src')).toEqual(["'self'"]);
    expect(d.get('connect-src')).toEqual([
      "'self'",
      SUPABASE,
      'wss://uywulupiovvzofbcrocj.supabase.co',
    ]);
    expect(d.get('worker-src')).toEqual(["'self'"]);
    expect(d.get('manifest-src')).toEqual(["'self'"]);
    expect(d.get('frame-src')).toEqual(["'none'"]);
    expect(d.get('object-src')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'self'"]);
    expect(d.get('form-action')).toEqual(["'self'"]);
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    expect(d.has('upgrade-insecure-requests')).toBe(true);
  });

  it('nemá unsafe-* ani wildcardy', () => {
    expect(csp).not.toContain('unsafe-');
    for (const [name, values] of d) {
      for (const value of values) {
        expect(value, name).not.toContain('*');
        // schéma bez hosta (https:, http:, wss:) by povolila celý internet
        expect(['https:', 'http:', 'wss:', 'ws:'], name).not.toContain(value);
      }
    }
  });
});

describe('buildCsp – vývoj', () => {
  const d = directives(
    buildCsp({ nonce: NONCE, supabaseUrl: 'http://127.0.0.1:54321', isDev: true }),
  );
  it('povolí eval a inline štýly iba pre next dev a lokálny Supabase cez ws', () => {
    expect(d.get('script-src')).toContain("'unsafe-eval'");
    expect(d.get('style-src')).toContain("'unsafe-inline'");
    expect(d.get('connect-src')).toContain('ws://127.0.0.1:54321');
    expect(d.has('upgrade-insecure-requests')).toBe(false);
  });
});

describe('createNonce', () => {
  it('je náhodný base64 reťazec so 128 bitmi', () => {
    const a = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(createNonce()).not.toBe(a);
  });
});
