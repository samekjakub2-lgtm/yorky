'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { PageHeader } from '@/components/page-header';
import { signOut } from '@/features/auth/actions';
import { PremiumCard } from '@/features/premium/premium-card';
import { usePremium } from '@/features/premium/use-premium';
import { deleteMyAccount, updateMyProfile } from '@/features/profile/actions';
import { profileKeys, useMyProfile } from '@/features/profile/api';
import { parseLookingFor, parseOrientation, parseRole } from '@/features/profile/attributes';
import { PhotoManager } from '@/features/profile/photo-manager';
import { ProfileAttributesForm } from '@/features/profile/profile-attributes-form';
import { LanguageSwitcher } from '@/features/locale/language-switcher';
import { ProfileDetailsForm } from '@/features/profile/profile-details-form';
import { PushToggle } from '@/features/push/push-toggle';
import { StatusSection } from '@/features/status/status-button';
import { VerificationCard } from '@/features/verification/verification-card';

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-4">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        className="accent-accent size-6"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

export function ProfileView() {
  const t = useTranslations('profile');
  const tPrivacy = useTranslations('legal.privacySection');
  const tAlbums = useTranslations('albums');
  const tLanguage = useTranslations('language');
  const queryClient = useQueryClient();
  const profile = useMyProfile();
  const premium = usePremium();
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  const onDelete = () =>
    startTransition(async () => {
      const result = await deleteMyAccount();
      if (!result.ok) setDeleteFailed(true);
    });

  const update = (patch: {
    hide_distance?: boolean;
    hide_online?: boolean;
    is_incognito?: boolean;
  }) =>
    startTransition(async () => {
      await updateMyProfile(patch);
      await queryClient.invalidateQueries({ queryKey: profileKeys.mine });
    });

  return (
    <>
      <PageHeader title={t('title')} />
      {profile.data ? (
        <div className="mb-8 flex flex-col gap-8">
          <PhotoManager />
          <Link
            href="/profile/albumy"
            className="bg-surface -mt-4 flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3">
            <Lock aria-hidden className="text-accent size-6 shrink-0" />
            <span className="flex flex-1 flex-col">
              <span className="font-semibold">{tAlbums('title')}</span>
              <span className="text-muted text-xs">{tAlbums('linkHint')}</span>
            </span>
            <ChevronRight aria-hidden className="text-muted size-5 shrink-0" />
          </Link>
          <VerificationCard />
          <PremiumCard />
          <StatusSection />
          <section aria-labelledby="details-title" className="flex flex-col gap-3">
            <h2 id="details-title" className="text-lg font-semibold">
              {t('details.title')}
            </h2>
            <ProfileDetailsForm
              initial={{
                display_name: profile.data.display_name,
                bio: profile.data.bio,
                height_cm: profile.data.height_cm,
                weight_kg: profile.data.weight_kg,
                penis_length_cm: profile.data.penis_length_cm,
              }}
            />
          </section>
          <section aria-labelledby="attributes-title" className="flex flex-col gap-3">
            <h2 id="attributes-title" className="text-lg font-semibold">
              {t('attributes.title')}
            </h2>
            <ProfileAttributesForm
              initial={{
                role: parseRole(profile.data.role),
                orientation: parseOrientation(profile.data.orientation),
                looking_for: parseLookingFor(profile.data.looking_for),
              }}
            />
          </section>
        </div>
      ) : null}
      {profile.data ? (
        <section className="flex flex-col divide-y divide-black/5 dark:divide-white/10">
          <Toggle
            label={t('hideDistance')}
            checked={profile.data.hide_distance}
            disabled={pending}
            onChange={(hide_distance) => update({ hide_distance })}
          />
          <Toggle
            label={t('hideOnline')}
            checked={profile.data.hide_online}
            disabled={pending}
            onChange={(hide_online) => update({ hide_online })}
          />
          <Toggle
            label={t('incognito')}
            checked={profile.data.is_incognito}
            disabled={pending || premium.data !== true}
            onChange={(is_incognito) => update({ is_incognito })}
          />
          {premium.data !== true ? (
            <p className="text-muted py-2 text-sm">{t('premiumRequired')}</p>
          ) : null}
          <p className="text-muted py-2 text-sm">{t('incognitoViewsHint')}</p>
          <PushToggle />
        </section>
      ) : null}

      <section aria-labelledby="language-title" className="mt-8 flex flex-col gap-2">
        <div className="flex min-h-12 items-center justify-between gap-4">
          <h2 id="language-title" className="font-semibold">
            {tLanguage('label')}
          </h2>
          <LanguageSwitcher />
        </div>
        <p className="text-muted text-sm">{tLanguage('hint')}</p>
      </section>

      <Link
        href="/profile/sukromie"
        className="bg-surface mt-8 flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3">
        <ShieldCheck aria-hidden className="text-accent size-6 shrink-0" />
        <span className="flex flex-1 flex-col">
          <span className="font-semibold">{tPrivacy('title')}</span>
          <span className="text-muted text-xs">{tPrivacy('linkHint')}</span>
        </span>
        <ChevronRight aria-hidden className="text-muted size-5 shrink-0" />
      </Link>

      <section className="mt-8 flex flex-col gap-3">
        <form action={signOut}>
          <Button type="submit" variant="secondary">
            {t('signOut')}
          </Button>
        </form>
        {confirmDelete ? (
          <div
            role="alertdialog"
            aria-labelledby="delete-confirm"
            className="bg-surface flex flex-col gap-3 rounded-2xl p-4">
            <p id="delete-confirm">{t('deleteAccountConfirm')}</p>
            <Button variant="danger" onClick={onDelete} loading={pending}>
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
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            {t('deleteAccount')}
          </Button>
        )}
      </section>
    </>
  );
}
