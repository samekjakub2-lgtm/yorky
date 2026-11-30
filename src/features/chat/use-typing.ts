'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createTypingReceiver,
  createTypingSender,
  type TypingReceiver,
  type TypingSender,
  TypingPayloadSchema,
} from '@/features/chat/typing';
import { createClient } from '@/lib/supabase/client';

/**
 * „Píše…“ cez Supabase Realtime Broadcast na súkromnom kanáli "conversation:<id>".
 * Nič sa neukladá do DB. Kto smie kanál čítať a posielať, rozhoduje RLS na
 * realtime.messages (iba účastníci bez bloku; so skrytým online stavom alebo
 * inkognitom server odosielanie odmietne).
 */
export function useTyping(conversationId: string) {
  const [isOtherTyping, setOtherTyping] = useState(false);
  const senderRef = useRef<TypingSender | null>(null);
  const receiverRef = useRef<TypingReceiver | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const receiver = createTypingReceiver(setOtherTyping);
    const channel = supabase.channel(`conversation:${conversationId}`, {
      config: { private: true, broadcast: { self: false } },
    });
    let subscribed = false;
    let cancelled = false;

    channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
      const parsed = TypingPayloadSchema.safeParse(payload);
      if (parsed.success) receiver.receive(parsed.data.typing);
    });

    const sender = createTypingSender((typing) => {
      if (!subscribed) return;
      void channel.send({ type: 'broadcast', event: 'typing', payload: { typing } });
    });
    senderRef.current = sender;
    receiverRef.current = receiver;

    // Súkromný kanál potrebuje JWT používateľa (Realtime Authorization).
    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      channel.subscribe((status) => {
        subscribed = status === 'SUBSCRIBED';
      });
    });

    return () => {
      cancelled = true;
      sender.stop();
      receiver.dispose();
      senderRef.current = null;
      receiverRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [conversationId]);

  /** Volaj pri každej zmene textu – odosiela sa s obmedzením. */
  const notifyTyping = useCallback(() => senderRef.current?.typing(), []);
  /** Po odoslaní správy, vymazaní poľa alebo odchode z poľa. */
  const stopTyping = useCallback(() => senderRef.current?.stop(), []);
  /** Prišla správa od druhej strany – indikátor hneď skry. */
  const clearOtherTyping = useCallback(() => receiverRef.current?.reset(), []);

  return { isOtherTyping, notifyTyping, stopTyping, clearOtherTyping };
}
