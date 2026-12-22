import 'server-only';

import { cookies } from 'next/headers';

import {
  canShowPushPrompt,
  nextPushHint,
  parsePushHint,
  PUSH_HINT_COOKIE,
  PUSH_HINT_MAX_AGE,
} from './push-hint';

/** Smie sa na tomto zariadení ukázať výzva na zapnutie upozornení? */
export async function readCanShowPushPrompt(): Promise<boolean> {
  return canShowPushPrompt(
    parsePushHint((await cookies()).get(PUSH_HINT_COOKIE)?.value),
    Date.now(),
  );
}

export async function writePushPromptDismissal(): Promise<void> {
  const store = await cookies();
  const current = parsePushHint(store.get(PUSH_HINT_COOKIE)?.value);
  store.set(PUSH_HINT_COOKIE, nextPushHint(current, Date.now()), {
    path: '/',
    maxAge: PUSH_HINT_MAX_AGE,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
  });
}
