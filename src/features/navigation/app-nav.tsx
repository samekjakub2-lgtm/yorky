'use client';

import { BottomNav } from '@/components/bottom-nav';
import { SideNav } from '@/components/side-nav';
import { useUnreadTotal } from '@/features/chat/api';

/** Hlavná navigácia s odznakom neprečítaných správ: spodná lišta na mobile, bočná od `md`. */
export function AppNav() {
  const unread = useUnreadTotal();
  return (
    <>
      <SideNav badges={{ chat: unread }} />
      <BottomNav badges={{ chat: unread }} />
    </>
  );
}
