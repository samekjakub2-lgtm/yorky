'use client';

import { ChevronDown, ChevronUp, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import {
  deleteProfileOption,
  moveProfileOption,
  type ProfileOptionError,
  saveProfileOption,
  setProfileOptionActive,
} from '@/features/admin/actions';
import { MAX_OPTION_LABEL } from '@/features/admin/schemas';
import { Badge } from '@/features/admin/ui';
import type { AttributeKind } from '@/features/profile/attributes';

export type EditableOption = {
  attribute: AttributeKind;
  key: string;
  labelSk: string;
  labelCs: string;
  isActive: boolean;
  profileCount: number;
};

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="bg-background flex size-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-30">
      {children}
    </button>
  );
}

/** Formulár s názvom SK + CZ (nová voľba aj premenovanie). */
function LabelsForm({
  title,
  initialSk = '',
  initialCs = '',
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  title: string;
  initialSk?: string;
  initialCs?: string;
  pending: boolean;
  error?: string;
  onSubmit: (labels: { labelSk: string; labelCs: string }) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('admin.options');
  const [labelSk, setLabelSk] = useState(initialSk);
  const [labelCs, setLabelCs] = useState(initialCs);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({ labelSk, labelCs });
  }

  return (
    <form onSubmit={submit} className="bg-background flex flex-col gap-2 rounded-2xl p-3">
      <p className="font-semibold">{title}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <TextField
          label={t('labelSk')}
          value={labelSk}
          onChange={(e) => setLabelSk(e.target.value)}
          maxLength={MAX_OPTION_LABEL}
          required
          autoFocus
        />
        <TextField
          label={t('labelCs')}
          value={labelCs}
          onChange={(e) => setLabelCs(e.target.value)}
          maxLength={MAX_OPTION_LABEL}
          required
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          loading={pending}
          disabled={labelSk.trim() === '' || labelCs.trim() === ''}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
}

/** Jedna voľba: poradie, premenovanie, skrytie, zmazanie. */
export function ProfileOptionRow({
  option,
  isFirst,
  isLast,
}: {
  option: EditableOption;
  isFirst: boolean;
  isLast: boolean;
}) {
  const t = useTranslations('admin.options');
  const router = useRouter();
  const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const ref = { attribute: option.attribute, key: option.key };
  const name = option.labelSk;

  function run(action: () => Promise<{ ok: true } | { ok: false; error: ProfileOptionError }>) {
    setError(undefined);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(t(`errors.${result.error}`));
        return;
      }
      setMode('view');
      router.refresh();
    });
  }

  if (mode === 'rename') {
    return (
      <li>
        <LabelsForm
          title={t('rename', { name })}
          initialSk={option.labelSk}
          initialCs={option.labelCs}
          pending={pending}
          error={error}
          onCancel={() => {
            setError(undefined);
            setMode('view');
          }}
          onSubmit={(labels) => run(() => saveProfileOption({ ...ref, ...labels }))}
        />
      </li>
    );
  }

  return (
    <li className="bg-background/60 flex flex-col gap-2 rounded-2xl p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex min-w-0 flex-col sm:flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className={`font-semibold ${option.isActive ? '' : 'text-muted line-through'}`}>
              {option.labelSk}
            </span>
            <span className="text-muted">·</span>
            <span className={option.isActive ? '' : 'text-muted line-through'}>
              {option.labelCs}
            </span>
            {option.isActive ? null : <Badge>{t('hidden')}</Badge>}
          </span>
          <span className="text-muted text-xs">
            {t('profileCount', { count: option.profileCount })} ·{' '}
            {t('keyHint', { key: option.key })}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <IconButton
            label={t('moveUp', { name })}
            disabled={isFirst || pending}
            onClick={() => run(() => moveProfileOption({ ...ref, direction: 'up' }))}>
            <ChevronUp aria-hidden className="size-5" />
          </IconButton>
          <IconButton
            label={t('moveDown', { name })}
            disabled={isLast || pending}
            onClick={() => run(() => moveProfileOption({ ...ref, direction: 'down' }))}>
            <ChevronDown aria-hidden className="size-5" />
          </IconButton>
          <IconButton
            label={t('rename', { name })}
            disabled={pending}
            onClick={() => setMode('rename')}>
            <Pencil aria-hidden className="size-5" />
          </IconButton>
          <IconButton
            label={option.isActive ? t('hideLabel', { name }) : t('showLabel', { name })}
            disabled={pending}
            onClick={() => run(() => setProfileOptionActive({ ...ref, active: !option.isActive }))}>
            {option.isActive ? (
              <EyeOff aria-hidden className="size-5" />
            ) : (
              <Eye aria-hidden className="size-5" />
            )}
          </IconButton>
          <IconButton
            label={t('deleteLabel', { name })}
            disabled={pending}
            onClick={() => setMode('delete')}>
            <Trash2 aria-hidden className="size-5 text-red-600" />
          </IconButton>
        </div>
      </div>
      {mode === 'delete' ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm">{t('deleteConfirm', { name, count: option.profileCount })}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setMode('view')} disabled={pending}>
              {t('cancel')}
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() => run(() => deleteProfileOption(ref))}>
              {t('deleteConfirmButton')}
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </li>
  );
}

/** Tlačidlo „Pridať voľbu“ → formulár SK + CZ; kľúč vytvorí databáza zo SK názvu. */
export function AddProfileOption({
  attribute,
  groupName,
}: {
  attribute: AttributeKind;
  groupName: string;
}) {
  const t = useTranslations('admin.options');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(labels: { labelSk: string; labelCs: string }) {
    setError(undefined);
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveProfileOption({ attribute, key: null, ...labels });
      if (!result.ok) {
        setError(t(`errors.${result.error}`));
        return;
      }
      setMessage(t('saved'));
      setOpen(false);
      setFormKey((k) => k + 1);
      router.refresh();
    });
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => {
            setMessage(undefined);
            setOpen(true);
          }}
          className="text-accent flex min-h-11 items-center gap-2 self-start rounded-xl px-1 text-sm font-semibold">
          <Plus aria-hidden className="size-5" />
          {t('add')}
        </button>
        {message ? (
          <p role="status" className="text-muted text-sm">
            {message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <LabelsForm
      key={formKey}
      title={t('addTitle', { group: groupName })}
      pending={pending}
      error={error}
      onCancel={() => {
        setError(undefined);
        setOpen(false);
      }}
      onSubmit={onSubmit}
    />
  );
}
