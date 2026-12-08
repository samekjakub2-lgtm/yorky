'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import type { DraftField, ProfileDraft } from '@/features/profile/profile-draft';
import {
  MAX_PROMPTS,
  PROMPT_ANSWER_MAX,
  PROMPT_KEYS,
  type ProfilePrompt,
  type PromptKey,
} from '@/features/profile/prompts';

type Props = {
  prompts: ProfilePrompt[];
  invalid: ReadonlySet<DraftField>;
  onChange: (field: 'prompts', value: ProfileDraft['prompts']) => void;
};

/**
 * Profilové otázky v záložke „Upraviť profil“: najviac 3 otázky z pevného zoznamu
 * s vlastnou odpoveďou. Súčasť konceptu – ukladá sa lištou „Uložiť zmeny“.
 */
export function PromptsFields({ prompts, invalid, onChange }: Props) {
  const t = useTranslations('prompts');
  const tCommon = useTranslations('common');
  const [pickerOpen, setPickerOpen] = useState(false);
  const used = new Set(prompts.map((item) => item.prompt_key));
  const available = PROMPT_KEYS.filter((key) => !used.has(key));
  const showErrors = invalid.has('prompts');

  const update = (index: number, answer: string) =>
    onChange(
      'prompts',
      prompts.map((item, i) => (i === index ? { ...item, answer } : item)),
    );
  const remove = (index: number) =>
    onChange(
      'prompts',
      prompts.filter((_, i) => i !== index),
    );
  const add = (key: PromptKey) => {
    setPickerOpen(false);
    onChange('prompts', [...prompts, { prompt_key: key, answer: '' }]);
  };

  return (
    <div className="flex flex-col gap-3">
      {prompts.length === 0 ? <p className="text-muted text-sm">{t('editEmpty')}</p> : null}
      <ul className="flex flex-col gap-3">
        {prompts.map((item, index) => (
          <PromptAnswerField
            key={item.prompt_key}
            item={item}
            showError={showErrors}
            onAnswer={(answer) => update(index, answer)}
            onRemove={() => remove(index)}
          />
        ))}
      </ul>
      {prompts.length < MAX_PROMPTS ? (
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="border-accent/40 text-accent flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed px-4 text-sm font-semibold">
          <Plus aria-hidden className="size-5" />
          {t('add', { count: prompts.length, max: MAX_PROMPTS })}
        </button>
      ) : (
        <p className="text-muted text-xs">{t('limitReached', { max: MAX_PROMPTS })}</p>
      )}

      <BottomSheet
        open={pickerOpen}
        title={t('pickTitle')}
        closeLabel={tCommon('close')}
        onClose={() => setPickerOpen(false)}>
        <ul className="flex flex-col gap-2 pb-2">
          {available.map((key) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => add(key)}
                className="bg-surface flex min-h-12 w-full items-center rounded-2xl px-4 py-3 text-left font-semibold">
                {t(`questions.${key}`)}
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>
    </div>
  );
}

function PromptAnswerField({
  item,
  showError,
  onAnswer,
  onRemove,
}: {
  item: ProfilePrompt;
  showError: boolean;
  onAnswer: (answer: string) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('prompts');
  const id = useId();
  const question = t(`questions.${item.prompt_key}`);
  const empty = item.answer.trim() === '';
  const error = showError && empty ? t('errors.empty') : undefined;

  return (
    <li className="bg-surface flex flex-col gap-2 rounded-2xl p-3">
      <div className="flex items-start gap-2">
        <label htmlFor={id} className="text-accent flex-1 pt-2.5 text-sm font-bold">
          {question}
        </label>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('remove', { question })}
          className="text-muted -mt-0.5 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full">
          <Trash2 aria-hidden className="size-5" />
        </button>
      </div>
      <textarea
        id={id}
        rows={2}
        maxLength={PROMPT_ANSWER_MAX}
        placeholder={t('answerPlaceholder')}
        value={item.answer}
        onChange={(event) => onAnswer(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="bg-background placeholder:text-muted rounded-xl px-3 py-2 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
      />
      <div className="flex items-center justify-between gap-2 text-xs">
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-red-600">
            {error}
          </p>
        ) : (
          <span />
        )}
        <p className="text-muted">
          {t('counter', { count: item.answer.length, max: PROMPT_ANSWER_MAX })}
        </p>
      </div>
    </li>
  );
}
