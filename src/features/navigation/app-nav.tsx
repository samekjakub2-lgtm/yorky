'use client';

import { BottomNav } from '@/components/bottom-nav';
import { useUnreadTotal } from '@/features/chat/api';

/** Spodná navigácia s odznakom neprečítaných správ. */
export function AppNav() {
  const unread = useUnreadTotal();
  return <BottomNav badges={{ chat: unread }} />;
}
