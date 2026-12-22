import { describe, expect, it } from 'vitest';

import cs from '../../messages/cs.json';
import globalError from '../../messages/global-error.json';
import sk from '../../messages/sk.json';

describe('global-error – texty pri páde koreňového layoutu', () => {
  it('zodpovedajú prekladom v sk.json a cs.json', () => {
    for (const [texts, messages] of [
      [globalError.sk, sk],
      [globalError.cs, cs],
    ] as const) {
      expect(texts).toEqual({
        errorTitle: messages.errorPages.errorTitle,
        errorBody: messages.errorPages.errorBody,
        retry: messages.common.retry,
      });
    }
  });
});
