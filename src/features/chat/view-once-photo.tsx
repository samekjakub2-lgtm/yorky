'use client';

import { EyeOff, Flame, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import { finishViewOnce, openViewOnce } from '@/features/chat/actions';
import { ChatPhoto } from '@/features/chat/chat-photo';
import type { ChatMessage } from '@/features/chat/messages-cache';
import { VIEW_ONCE_SECONDS } from '@/features/chat/photo-path';

/**
 * Jednorazová fotka (Prémium). Príjemca vidí iba zamknutú kartu; ťuk ju na serveri označí
 * ako otvorenú a podpíše URL na 10 s. Obrázok sa stiahne bez cache do pamäte (blob:),
 * po 10 s alebo zatvorení sa uvoľní a server fotku zmaže. Druhýkrát sa otvoriť nedá.
 * Odosielateľ vidí svoju fotku, kým ju príjemca neotvorí.
 */
export function ViewOnceMessage({ message, mine }: { message: ChatMessage; mine: boolean }) {
  const t = useTranslations('chat.viewOnce');
  const opened = message.view_once_opened_at !== null || message.photo_path === null;

  if (mine) {
    return message.photo_path && !opened ? (
      <div className="flex flex-col items-end gap-1">
        <ChatPhoto path={message.photo_path} mine />
        <span className="text-muted flex items-center gap-1 px-1 text-xs">
          <Flame aria-hidden className="size-3.5" />
          {t('sentUnopened')}
        </span>
      </div>
    ) : (
      <StatusCard mine label={t('sentOpened')} />
    );
  }

  return opened ? (
    <StatusCard mine={false} label={t('gone')} />
  ) : (
    <RecipientCard messageId={message.id} />
  );
}

function StatusCard({ mine, label }: { mine: boolean; label: string }) {
  return (
    <p
      className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-sm italic ${
        mine ? 'bg-brand/70 text-on-brand' : 'bg-surface text-muted'
      }`}>
      <EyeOff aria-hidden className="size-4 shrink-0" />
      {label}
    </p>
  );
}

type OpenState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'open'; url: string }
  | { kind: 'gone' }
  | { kind: 'error' };

function RecipientCard({ messageId }: { messageId: string }) {
  const t = useTranslations('chat.viewOnce');
  const [state, setState] = useState<OpenState>({ kind: 'idle' });

  const onOpen = async () => {
    setState({ kind: 'loading' });
    const result = await openViewOnce(messageId);
    if (!result.ok) {
      setState(result.error === 'already_viewed' ? { kind: 'gone' } : { kind: 'error' });
      return;
    }
    try {
      // Bez HTTP cache a bez referrera – obrázok žije iba v pamäti tejto obrazovky.
      const response = await fetch(result.data, {
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error('fetch_failed');
      const blob = await response.blob();
      setState({ kind: 'open', url: URL.createObjectURL(blob) });
    } catch {
      await finishViewOnce(messageId);
      setState({ kind: 'error' });
    }
  };

  const onClose = useCallback(() => {
    setState((current) => {
      if (current.kind === 'open') URL.revokeObjectURL(current.url);
      return { kind: 'gone' };
    });
    void finishViewOnce(messageId);
  }, [messageId]);

  if (state.kind === 'gone') return <StatusCard mine={false} label={t('gone')} />;

  return (
    <>
      <button
        type="button"
        onClick={() => void onOpen()}
        disabled={state.kind === 'loading' || state.kind === 'open'}
        aria-busy={state.kind === 'loading'}
        className="bg-surface flex min-h-16 w-56 items-center gap-3 rounded-2xl px-3 py-2 text-left disabled:opacity-70">
        <span className="bg-brand text-on-brand flex size-11 shrink-0 items-center justify-center rounded-full">
          {state.kind === 'loading' ? (
            <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <Flame aria-hidden className="size-5" />
          )}
        </span>
        <span className="flex flex-col">
          <span className="text-sm font-semibold">{t('locked')}</span>
          <span className="text-muted text-xs">
            {state.kind === 'error'
              ? t('errors.failed')
              : t('tapToView', { seconds: VIEW_ONCE_SECONDS })}
          </span>
        </span>
      </button>
      {state.kind === 'open' ? <ViewOnceViewer url={state.url} onClose={onClose} /> : null}
    </>
  );
}

/** Celoobrazovkový náhľad s 10-sekundovým odpočtom; po ňom (alebo zatvorení) fotka zmizne. */
function ViewOnceViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const t = useTranslations('chat.viewOnce');
  const [left, setLeft] = useState(VIEW_ONCE_SECONDS);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const started = Date.now();
    const timer = window.setInterval(() => {
      const remaining = VIEW_ONCE_SECONDS - Math.floor((Date.now() - started) / 1000);
      setLeft(Math.max(remaining, 0));
      if (remaining <= 0) onClose();
    }, 250);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // Prepnutie aplikácie do pozadia = koniec prezerania.
    const onHidden = () => {
      if (document.visibilityState === 'hidden') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('viewerLabel')}
      onContextMenu={(event) => event.preventDefault()}
      className="fixed inset-0 z-50 flex flex-col bg-black px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] text-white select-none">
      <header className="flex items-center justify-between gap-2">
        <span
          aria-live="polite"
          className="flex size-11 items-center justify-center rounded-full border-2 border-white/60 text-sm font-semibold tabular-nums">
          {left}
        </span>
        <span className="text-sm text-white/70">{t('countdown', { seconds: left })}</span>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="-mr-2 flex size-11 items-center justify-center rounded-full">
          <X aria-hidden className="size-6" />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 items-center justify-center py-4">
        {/* blob: URL iba v pamäti; nie next/image ani service worker cache. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={t('alt')}
          draggable={false}
          className="pointer-events-none max-h-full max-w-full rounded-2xl object-contain"
        />
      </div>
    </div>
  );
}
