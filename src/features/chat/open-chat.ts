'use client';

import { useRouter } from 'next/navigation';

import { useStartConversation } from '@/features/chat/api';
import { setPendingDraft } from '@/features/chat/pending-draft';

/**
 * Otvorí (alebo vytvorí) konverzáciu a prejde do nej; voliteľne s predvyplneným textom,
 * ktorý si chat vyzdvihne z pamäte (pending-draft), nie z URL.
 */
export function useOpenChat() {
  const router = useRouter();
  const start = useStartConversation();
  const open = async (userId: string, draft?: string) => {
    const conversationId = await start.mutateAsync(userId);
    if (draft) setPendingDraft(conversationId, draft);
    router.push(`/chat/${conversationId}`);
  };
  return { open, isPending: start.isPending };
}
