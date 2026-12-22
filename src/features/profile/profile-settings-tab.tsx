'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Ban, ChevronRight, LogOut, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { Switch } from '@/components/switch';
import { signOut } from '@/features/auth/actions';
import { LanguageSwitcher } from '@/features/locale/language-switcher';
import { usePremium } from '@/features/premium/use-premium';
import { deleteMyAccount, updateMyProfile } from '@/features/profile/actions';
import { profileKeys } from '@/features/profile/api';
import { PushToggle } from '@/features/push/push-toggle';
import { ThemeSwitcher } from '@/features/theme/theme-switcher';

type SettingsFlags = {
  hide_distance: boolean;
  hide_online: boolean;
  is_incognito: boolean;
  email_notifications: boolean;
};

function Group({
  id,
  title,
  tone = 'default',
  children,
}: {
  id: string;
  title: string;
  tone?: 'default' | 'danger';
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex flex-col gap-1 rounded-3xl p-4 ${
        tone === 'danger' ? 'border border-red-500/40 bg-red-500/5' : 'bg-surface'
      }`}>
      <h2
        id={id}
        className={`mb-1 text-xs font-bold tracking-wider uppercase ${
          tone === 'danger' ? 'text-red-500' : 'text-muted'
        }`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Riadok s popisom vľavo a ovládacím prvkom vpravo (jazyk, téma). */
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        {hint ? <span className="text-muted text-xs">{hint}</span> : null}
      </span>
      {children}
    </div>
  );
}

/**
 * Záložka „Nastavenia a súkromie“. Prepínače sa ukladajú hneď (súkromie musí platiť okamžite),
 * nie lištou „Uložiť zmeny“; pri chybe sa vrátia späť.
 */
export function ProfileSettingsTab({ flags }: { flags: SettingsFlags }) {
  const t = useTranslations('profile');
  const tGroups = useTranslations('profile.groups');
  const tPrivacy = useTranslations('legal.privacySection');
  const tBlocked = useTranslations('safety.blocked');
  const tLanguage = useTranslations('language');
  const tTheme = useTranslations('theme');
  const queryClient = useQueryClient();
  const premium = usePremium();
  const isPremium = premium.data === true;
  const [optimistic, setOptimistic] = useState<Partial<SettingsFlags>>({});
  const [failedFlag, setFailedFlag] = useState<keyof SettingsFlags | null>(null);
  const [, startTransition] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const value = { ...flags, ...optimistic };

  const update = <K extends keyof SettingsFlags>(key: K, next: SettingsFlags[K]) => {
    setOptimistic((current) => ({ ...current, [key]: next }));
    setFailedFlag(null);
    startTransition(async () => {
      const result = await updateMyProfile({ [key]: next });
      if (!result.ok) setFailedFlag(key);
      await queryClient.invalidateQueries({ queryKey: profileKeys.mine });
      // Po načítaní platí stav zo servera (pri chybe sa prepínač vráti).
      setOptimistic((current) => {
        const rest = { ...current };
        delete rest[key];
        return rest;
      });
    });
  };

  const onDelete = () =>
    startDelete(async () => {
      const result = await deleteMyAccount();
      if (!result.ok) setDeleteFailed(true);
    });

  return (
    <div className="flex flex-col gap-4">
      <Group id="settings-privacy" title={tGroups('privacy')}>
        <div className="flex flex-col divide-y divide-black/5 dark:divide-white/10">
          <Switch
            label={t('hideDistance')}
            description={t('hideDistanceHint')}
            checked={value.hide_distance}
            onChange={(on) => update('hide_distance', on)}
          />
          <Switch
            label={t('hideOnline')}
            description={t('hideOnlineHint')}
            checked={value.hide_online}
            onChange={(on) => update('hide_online', on)}
          />
          <Switch
            label={t('incognito')}
            badge={t('premiumBadge')}
            description={`${isPremium ? '' : `${t('premiumRequired')} `}${t('incognitoViewsHint')}`}
            checked={value.is_incognito}
            disabled={!isPremium}
            onChange={(on) => update('is_incognito', on)}
          />
        </div>
        {failedFlag && failedFlag !== 'email_notifications' ? (
          <p role="alert" className="text-sm text-red-600">
            {t('settingsFailed')}
          </p>
        ) : null}
      </Group>

      <Group id="settings-appearance" title={tGroups('appearance')}>
        <Row label={tTheme('label')} hint={tTheme('hint')}>
          <ThemeSwitcher />
        </Row>
        <Row label={tLanguage('label')} hint={tLanguage('hint')}>
          <LanguageSwitcher />
        </Row>
        <div className="border-t border-black/5 dark:border-white/10">
          <PushToggle />
        </div>
        <div className="border-t border-black/5 dark:border-white/10">
          <Switch
            label={t('emailNotifications')}
            description={t('emailNotificationsHint')}
            checked={value.email_notifications}
            onChange={(on) => update('email_notifications', on)}
          />
        </div>
        {failedFlag === 'email_notifications' ? (
          <p role="alert" className="text-sm text-red-600">
            {t('settingsFailed')}
          </p>
        ) : null}
      </Group>

      <Group id="settings-account" title={tGroups('account')}>
        <Link
          href="/profile/sukromie"
          className="-mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2">
          <ShieldCheck aria-hidden className="text-accent size-6 shrink-0" />
          <span className="flex flex-1 flex-col">
            <span className="font-medium">{tPrivacy('title')}</span>
            <span className="text-muted text-xs">{tPrivacy('linkHint')}</span>
          </span>
          <ChevronRight aria-hidden className="text-muted size-5 shrink-0" />
        </Link>
        <Link
          href="/profile/zablokovani"
          className="-mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2">
          <Ban aria-hidden className="text-muted size-6 shrink-0" />
          <span className="flex flex-1 flex-col">
            <span className="font-medium">{tBlocked('title')}</span>
            <span className="text-muted text-xs">{tBlocked('linkHint')}</span>
          </span>
          <ChevronRight aria-hidden className="text-muted size-5 shrink-0" />
        </Link>
        <form action={signOut} className="border-t border-black/5 pt-1 dark:border-white/10">
          <button
            type="submit"
            className="-mx-2 flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 font-medium">
            <LogOut aria-hidden className="text-muted size-5 shrink-0" />
            {t('signOut')}
          </button>
        </form>
      </Group>

      <div className="mt-8">
        <Group id="settings-danger" title={tGroups('danger')} tone="danger">
          {confirmDelete ? (
            <div
              role="alertdialog"
              aria-labelledby="delete-confirm"
              className="flex flex-col gap-3">
              <p id="delete-confirm">{t('deleteAccountConfirm')}</p>
              <Button variant="danger" onClick={onDelete} loading={deleting}>
                {t('deleteAccount')}
              </Button>
              {deleteFailed ? (
                <p role="alert" className="text-sm text-red-600">
                  {t('deleteFailed')}
                </p>
              ) : null}
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                {t('cancel')}
              </Button>
            </div>
          ) : (
            <>
              <p className="text-muted mb-2 text-sm">{tGroups('dangerHint')}</p>
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                {t('deleteAccount')}
              </Button>
            </>
          )}
        </Group>
      </div>
    </div>
  );
}
