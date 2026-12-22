import { describe, expect, it } from 'vitest';

import { notificationOptions, parsePush, pushTexts } from '@/features/push/push-texts';
import cs from '../../messages/cs.json';
import sk from '../../messages/sk.json';

const payload = (value: unknown) => ({ json: () => value });

describe('push – jazyk notifikácie', () => {
  it('ručne zvolený jazyk z payloadu má prednosť pred jazykom zariadenia', () => {
    expect(parsePush(payload({ type: 'message', lang: 'cs' }), 'sk-SK')).toEqual({
      type: 'message',
      lang: 'cs',
    });
    expect(parsePush(payload({ type: 'like', lang: 'sk' }), 'cs-CZ').lang).toBe('sk');
  });

  it('bez jazyka v payloade (staršie upozornenie) → jazyk zariadenia', () => {
    expect(parsePush(payload({ type: 'match' }), 'cs-CZ').lang).toBe('cs');
    expect(parsePush(payload({ type: 'match' }), 'en-US').lang).toBe('sk');
  });

  it('neznámy typ, neplatný jazyk alebo pokazený payload → bezpečné predvolené hodnoty', () => {
    expect(parsePush(payload({ type: 'x', lang: 'de' }), 'sk')).toEqual({
      type: 'message',
      lang: 'sk',
    });
    const broken = {
      json: () => {
        throw new Error('not json');
      },
    };
    expect(parsePush(broken, 'cs')).toEqual({ type: 'message', lang: 'cs' });
    expect(parsePush(null, 'sk')).toEqual({ type: 'message', lang: 'sk' });
  });

  it('texty sú z prekladov zvoleného jazyka', () => {
    expect(pushTexts('message', 'cs')).toEqual({
      title: cs.push.newMessageTitle,
      body: cs.push.newMessageBody,
    });
    expect(pushTexts('tap', 'sk')).toEqual({
      title: sk.push.newTapTitle,
      body: sk.push.newTapBody,
    });
  });

  it('udelené prémium: typ premium, text bez dátumu a správy od admina', () => {
    expect(parsePush(payload({ type: 'premium', lang: 'cs' }), 'sk')).toEqual({
      type: 'premium',
      lang: 'cs',
    });
    expect(pushTexts('premium', 'sk')).toEqual({
      title: sk.push.premiumTitle,
      body: sk.push.premiumBody,
    });
  });

  it('žiadosť o album: typ album_request, text bez mena žiadateľa', () => {
    expect(parsePush(payload({ type: 'album_request', lang: 'sk' }), 'cs')).toEqual({
      type: 'album_request',
      lang: 'sk',
    });
    expect(pushTexts('album_request', 'cs')).toEqual({
      title: cs.push.albumRequestTitle,
      body: cs.push.albumRequestBody,
    });
  });
});

describe('push – nové nahlásenie pre moderátora', () => {
  it('text neprezradí rolu ani čoho sa upozornenie týka', () => {
    expect(parsePush(payload({ type: 'report', lang: 'sk' }), 'cs').type).toBe('report');
    for (const lang of ['sk', 'cs'] as const) {
      const { title, body } = pushTexts('report', lang);
      expect(title).toBe('Yorky');
      expect(body).not.toMatch(/admin|moder|nahl/i);
    }
  });
});

describe('push – možnosti notifikácie', () => {
  it('rovnaký tag nahradí staré upozornenie, ale renotify vždy znova upozorní', () => {
    const options = notificationOptions('message', 'telo', '/chat');
    expect(options.tag).toBe('message');
    expect(options.renotify).toBe(true);
    expect(options.data).toEqual({ url: '/chat' });
  });
});
