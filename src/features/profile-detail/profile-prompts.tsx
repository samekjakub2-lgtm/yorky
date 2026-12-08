'use client';

import { MessageCircleReply } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { ProfilePrompt } from '@/features/profile/prompts';

/**
 * Vyplnené profilové otázky ako samostatné karty („teplé nočné mesto“: tmavá plocha,
 * koralovo-broskyňový pás vľavo). `onReply` = tlačidlo „Odpovedať na toto“ (nie vo vlastnom náhľade).
 */
export function ProfilePromptCards({
  prompts,
  onReply,
  pending = false,
}: {
  prompts: readonly ProfilePrompt[];
  onReply?: (prompt: ProfilePrompt) => void;
  pending?: boolean;
}) {
  const t = useTranslations('prompts');
  if (prompts.length === 0) return null;

  return (
    <section aria-label={t('sectionTitle')} className="flex flex-col gap-3">
      {prompts.map((prompt) => {
        const question = t(`questions.${prompt.prompt_key}`);
        return (
          <article
            key={prompt.prompt_key}
            className="bg-surface relative flex flex-col gap-2 overflow-hidden rounded-3xl p-4 pl-5">
            <span aria-hidden className="bg-brand absolute inset-y-0 left-0 w-1.5" />
            <h2 className="text-accent text-sm font-bold">{question}</h2>
            <p className="text-xl leading-snug font-extrabold break-words">{prompt.answer}</p>
            {onReply ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => onReply(prompt)}
                aria-label={t('replyLabel', { question })}
                className="bg-background text-foreground mt-1 flex min-h-11 items-center gap-2 self-start rounded-full px-4 text-sm font-semibold disabled:opacity-50">
                <MessageCircleReply aria-hidden className="text-accent size-4" />
                {t('reply')}
              </button>
            ) : null}
          </article>
        );
      })}
    </section>
  );
}
