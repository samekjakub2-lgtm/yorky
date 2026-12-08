'use client';

import { useTranslations } from 'next-intl';

import { useOpenChat } from '@/features/chat/open-chat';
import type { ProfilePrompt } from '@/features/profile/prompts';

/**
 * Prechod z detailu profilu do chatu: obyčajná správa, odpoveď na profilovú otázku
 * (predvyplnená citácia otázky a odpovede) alebo zdvorilá žiadosť o súkromný album.
 */
export function useProfileChat(userId: string, onError: () => void) {
  const tPrompts = useTranslations('prompts');
  const tTeaser = useTranslations('profileDetail.albumTeaser');
  const chat = useOpenChat();

  const run = async (draft?: string) => {
    try {
      await chat.open(userId, draft);
    } catch {
      onError();
    }
  };

  return {
    isPending: chat.isPending,
    message: () => run(),
    replyTo: (prompt: ProfilePrompt) =>
      run(
        tPrompts('replyDraft', {
          question: tPrompts(`questions.${prompt.prompt_key}`),
          answer: prompt.answer,
        }),
      ),
    requestAlbum: () => run(tTeaser('requestDraft')),
  };
}
