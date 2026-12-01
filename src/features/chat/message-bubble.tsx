'use client';

import { AlbumCard } from '@/features/albums/album-card';
import { ChatPhoto } from '@/features/chat/chat-photo';
import type { ChatMessage } from '@/features/chat/messages-cache';

/** Jedna správa – text, fotka alebo karta albumu – s časom a prípadne „Prečítané“. */
export function MessageBubble({
  message,
  mine,
  meta,
  partnerId,
}: {
  message: ChatMessage;
  mine: boolean;
  meta: string;
  partnerId: string | null;
}) {
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {message.photo_path ? (
        <ChatPhoto path={message.photo_path} mine={mine} />
      ) : message.album_id || message.album_revoked_at ? (
        <AlbumCard message={message} mine={mine} partnerId={partnerId} />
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
