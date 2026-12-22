'use client';

import { Bell } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '@/components/button';
import { dismissPushPrompt } from '@/features/push/actions';
import { enablePush } from '@/features/push/enable-push';
import { IosInstallGuide } from '@/features/push/ios-install-guide';
import { onSent, PUSH_PROMPT_SLOT_ID } from '@/features/push/prompt-signal';
import { getPushSubscription, isPushSupported, needsInstallForPush } from '@/lib/platform/push';

type Mode = 'ask' | 'busy' | 'failed' | 'ios' | 'done';
type Card = { mode: Mode; pathname: string; slot: HTMLElement | null };
const DONE_MS = 3_000;

/** Čo má zmysel ponúknuť na tomto zariadení; null = nič (zapnuté, zakázané, nepodporované). */
async function detectOffer(): Promise<'ask' | 'ios' | null> {
  if (needsInstallForPush()) return 'ios';
  if (!isPushSupported() || Notification.permission === 'denied') return null;
  return (await getPushSubscription()) ? null : 'ask';
}

/** Obrazovky s ovládaním dole (Karty, detail profilu) – karta je tam hore, aby ho nezakryla. */
const hasBottomControls = (pathname: string) => /^\/discover\/.|^\/swipe/.test(pathname);

/**
 * Jemná výzva na upozornenia hneď po odoslaní správy alebo lajku – vtedy dávajú zmysel. Neblokuje
 * obrazovku a povolenie si prehliadač vypýta až po „Zapnúť“. Najviac raz za otvorenie appky.
 */
export function PushPrompt({ canShow }: { canShow: boolean }) {
  const t = useTranslations('push');
  const pathname = usePathname();
  // Karta patrí k obrazovke, kde sa ukázala – po prechode inam zmizne sama.
  const [card, setCard] = useState<Card | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const offered = useRef(!canShow);

  useEffect(
    () =>
      onSent(() => {
        if (offered.current) return;
        offered.current = true;
        detectOffer()
          .then((mode) => {
            if (!mode) return;
            const slot = document.getElementById(PUSH_PROMPT_SLOT_ID);
            setCard({ mode, pathname: window.location.pathname, slot });
          })
          .catch(() => undefined); // Doplnok – bez výzvy sa nič nestane.
      }),
    [],
  );

  const mode = card && card.pathname === pathname ? card.mode : null;
  const setMode = (next: Mode) => setCard((current) => current && { ...current, mode: next });

  useEffect(() => {
    if (mode !== 'done') return;
    const timer = window.setTimeout(() => setCard(null), DONE_MS);
    return () => window.clearTimeout(timer);
  }, [mode]);

  const dismiss = () => {
    setCard(null);
    void dismissPushPrompt().catch(() => undefined);
  };

  const enable = async () => {
    setMode('busy');
    const result = await enablePush();
    if (result === 'on') setMode('done');
    else if (result === 'denied') setCard(null);
    else setMode('failed');
  };

  const slot = mode ? (card?.slot ?? null) : null;
  const placement = slot
    ? 'mb-1'
    : `fixed inset-x-4 z-30 mx-auto max-w-sm ${
        hasBottomControls(pathname)
          ? 'top-[calc(env(safe-area-inset-top)+4.25rem)]'
          : 'bottom-[calc(var(--bottom-nav)+env(safe-area-inset-bottom)+0.75rem)] md:bottom-6'
      }`;
  const content = (
    <div role="status" className="contents">
      {mode ? (
        <section
          aria-label={t('switchLabel')}
          className={`bg-background text-foreground ring-foreground/10 flex flex-col gap-3 rounded-3xl p-4 shadow-2xl ring-1 ${placement}`}>
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="bg-accent-soft text-accent flex size-10 shrink-0 items-center justify-center rounded-2xl">
              <Bell className="size-5" />
            </span>
            {mode === 'done' ? (
              <p className="self-center font-semibold">{t('prompt.done')}</p>
            ) : (
              <div className="flex flex-col gap-0.5">
                <p className="font-semibold">{t('prompt.title')}</p>
                <p className="text-muted text-sm">
                  {mode === 'ios' ? t('prompt.iosBody') : t('prompt.body')}
                </p>
                {mode === 'failed' ? <p className="text-sm text-red-600">{t('error')}</p> : null}
              </div>
            )}
          </div>
          {mode === 'done' ? null : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={dismiss}
                disabled={mode === 'busy'}
                className="text-muted min-h-12 shrink-0 px-3 text-sm font-semibold">
                {t('prompt.later')}
              </button>
              {mode === 'ios' ? (
                <Button
                  onClick={() => {
                    setGuideOpen(true);
                    dismiss();
                  }}>
                  {t('prompt.showGuide')}
                </Button>
              ) : (
                <Button onClick={() => void enable()} loading={mode === 'busy'}>
                  {t('prompt.enable')}
                </Button>
              )}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );

  return (
    <>
      {slot ? createPortal(content, slot) : content}
      <IosInstallGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}
