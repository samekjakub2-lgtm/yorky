'use client';

import { useSelectedLayoutSegment } from 'next/navigation';
import type { ReactNode } from 'react';

import { ScreenBackdrop } from '@/components/screen-backdrop';
import { ChatListView } from '@/features/chat/chat-list-view';

/**
 * Chat v jednom rozložení pre všetky šírky. Zoznam konverzácií je v DOM iba raz (má vlastný
 * Realtime kanál `conversations`, dve inštancie by sa pobili):
 * - mobil/tablet: `/chat` = zoznam, `/chat/[id]` = iba konverzácia (ako doteraz),
 * - desktop (`lg`): zoznam vľavo, vpravo otvorená konverzácia alebo výzva vybrať ju.
 */
export function ChatShell({ children }: { children: ReactNode }) {
  // null = sme priamo na /chat (žiadna otvorená konverzácia).
  const conversationOpen = useSelectedLayoutSegment() !== null;

  return (
    <>
      {/* Pozadie je tu, nie v stránkach: pravý panel je na mobile pri zozname skrytý (`hidden`). */}
      <ScreenBackdrop variant={conversationOpen ? 'conversation' : 'chats'} />
      <div className="lg:grid lg:h-[calc(100dvh-2rem-env(safe-area-inset-top))] lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]">
        <aside
          className={`${conversationOpen ? 'hidden lg:block' : ''} lg:overflow-y-auto lg:overscroll-contain lg:border-r lg:border-black/5 lg:pr-4 lg:dark:border-white/10`}>
          <ChatListView />
        </aside>
        <div className={`${conversationOpen ? '' : 'hidden lg:block'} min-w-0 lg:min-h-0 lg:pl-6`}>
          {children}
        </div>
      </div>
    </>
  );
}
