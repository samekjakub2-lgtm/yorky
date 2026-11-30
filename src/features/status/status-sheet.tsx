'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { SingleChipGroup } from '@/components/chip';
import { TextField } from '@/components/text-field';
import { useClearMyStatus, useMyStatus, useSetMyStatus } from '@/features/status/api';
import {
  normalizeStatusText,
  STATUS_DURATIONS,
  STATUS_PRESETS,
  STATUS_TEXT_MAX,
  type StatusDuration,
  type StatusPreset,
} from '@/features/status/schemas';

type StatusSheetProps = { open: boolean; onClose: () => void };

/** Nastavenie statusu „Práve teraz“: predvoľba alebo vlastný text, 2 alebo 4 hodiny. */
export function StatusSheet({ open, onClose }: StatusSheetProps) {
  const t = useTranslations('status');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const current = useMyStatus();
  const setStatus = useSetMyStatus();
  const clearStatus = useClearMyStatus();
  const [preset, setPreset] = useState<StatusPreset | null>(null);
  const [text, setText] = useState('');
  const [hours, setHours] = useState<StatusDuration>(2);
  const [error, setError] = useState<string>();
  const [wasOpen, setWasOpen] = useState(open);

  // Pri každom otvorení začni z aktuálneho statusu.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPreset(current?.preset ?? null);
      setText(current?.preset ? '' : (current?.text ?? ''));
      setError(undefined);
    }
  }

  const cleanText = normalizeStatusText(text);
  const canSave = preset !== null || (cleanText.length > 0 && cleanText.length <= STATUS_TEXT_MAX);

  const onSave = async () => {
    setError(undefined);
    try {
      await setStatus.mutateAsync(preset ? { preset, hours } : { text: cleanText, hours });
      onClose();
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'rate_limited'
          ? tCommon('errors.rateLimited')
          : t('errors.failed'),
      );
    }
  };

  const onClear = async () => {
    setError(undefined);
    try {
      await clearStatus.mutateAsync();
      onClose();
    } catch {
      setError(t('errors.failed'));
    }
  };

  return (
    <BottomSheet
      open={open}
      title={t('title')}
      closeLabel={tCommon('close')}
      onClose={onClose}
      footer={
        <>
          {current ? (
            <Button
              variant="secondary"
              loading={clearStatus.isPending}
              onClick={() => void onClear()}>
              {t('clear')}
            </Button>
          ) : null}
          <Button loading={setStatus.isPending} disabled={!canSave} onClick={() => void onSave()}>
            {current ? t('update') : t('set')}
          </Button>
        </>
      }>
      <div className="flex flex-col gap-6">
        <p className="text-muted text-sm">
          {current
            ? t('activeUntil', { time: format.dateTime(current.expiresAt, { timeStyle: 'short' }) })
            : t('hint')}
        </p>
        <SingleChipGroup
          label={t('presetsLabel')}
          options={STATUS_PRESETS.map((value) => ({ value, label: t(`presets.${value}`) }))}
          value={preset}
          onChange={(value) => {
            setPreset(value);
            if (value) setText('');
          }}
        />
        <div className="flex flex-col gap-1">
          <TextField
            label={t('customLabel')}
            placeholder={t('customPlaceholder')}
            value={text}
            maxLength={STATUS_TEXT_MAX}
            enterKeyHint="done"
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value.trim()) setPreset(null);
            }}
          />
          <p className="text-muted self-end text-xs" aria-live="polite">
            {t('counter', { count: cleanText.length, max: STATUS_TEXT_MAX })}
          </p>
        </div>
        <SingleChipGroup
          label={t('durationLabel')}
          options={STATUS_DURATIONS.map((value) => ({
            value: String(value) as `${StatusDuration}`,
            label: t('hours', { count: value }),
          }))}
          value={String(hours) as `${StatusDuration}`}
          onChange={(value) => {
            if (value) setHours(Number(value) as StatusDuration);
          }}
        />
        <p className="text-muted text-xs">{t('privacyHint')}</p>
        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
