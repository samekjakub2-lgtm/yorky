'use client';

import { useTranslations } from 'next-intl';

import { useOpenChat } from '@/features/chat/open-chat';
import { useStartChatError } from '@/features/chat/start-chat-error';
import type { ProfilePrompt } from '@/features/profile/prompts';

/**
 * Prechod z detailu profilu do chatu: obyčajná správa, odpoveď na profilovú otázku
 * (predvyplnená citácia otázky a odpovede).
 */
export function useProfileChat(userId: string, onError: (message: string) => void) {
  const tPrompts = useTranslations('prompts');
  const tCommon = useTranslations('common');
  const chat = useOpenChat();
  const startChatError = useStartChatError();

  const run = async (draft?: string) => {
    try {
      await chat.open(userId, draft);
    } catch (e) {
      onError(startChatError(e, tCommon('errors.generic')));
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
  };
}
