'use client';

import { ChatPhoto } from '@/features/chat/chat-photo';
import type { ChatMessage } from '@/features/chat/messages-cache';

/** Jedna správa – text alebo fotka – s časom a prípadne „Prečítané“. */
export function MessageBubble({
  message,
  mine,
  meta,
}: {
  message: ChatMessage;
  mine: boolean;
  meta: string;
}) {
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {message.photo_path ? (
        <ChatPhoto path={message.photo_path} mine={mine} />
      ) : (
        <p
          className={`max-w-[80%] rounded-2xl px-3 py-2 break-words whitespace-pre-wrap ${
            mine ? 'bg-brand text-white' : 'bg-surface'
          }`}>
          {message.body}
        </p>
      )}
      <span className="text-muted px-1 text-[11px]">{meta}</span>
    </div>
  );
}
