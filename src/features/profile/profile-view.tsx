'use client';

import { ChevronRight, Lock } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useState } from 'react';

import { PageHeader } from '@/components/page-header';
import { useMyProfile } from '@/features/profile/api';
import { PhotoManager } from '@/features/profile/photo-manager';
import { AttributesFields } from '@/features/profile/profile-attributes-form';
import { AboutFields, BodyFields } from '@/features/profile/profile-details-form';
import { ProfileCompletionCard } from '@/features/profile/profile-completion-card';
import { ProfileHeader } from '@/features/profile/profile-header';
import { PromptsFields } from '@/features/profile/profile-prompts-form';
import { ProfileSettingsTab } from '@/features/profile/profile-settings-tab';
import { SaveBar } from '@/features/profile/save-bar';
import { PROFILE_TABS, type ProfileTab } from '@/features/profile/tabs';
import { useProfileDraft } from '@/features/profile/use-profile-draft';

/** Kam v úpravách skočí ďalší krok z ukazovateľa dokončenia. */
const COMPLETION_TARGETS = {
  photo: 'photos-title',
  looking_for: 'attributes-title',
  bio: 'about-title',
  prompt: 'prompts-title',
} as const;

type MyProfile = NonNullable<ReturnType<typeof useMyProfile>['data']>;

function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {hint ? <p className="text-muted text-xs">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Obrazovka Profil: hlavička + záložky „Upraviť profil“ a „Nastavenia a súkromie“. */
export function ProfileView({ initialTab }: { initialTab: ProfileTab }) {
  const t = useTranslations('profile');
  const tCommon = useTranslations('common');
  const profile = useMyProfile();

  return (
    <>
      <PageHeader title={t('title')} />
      {profile.data ? (
        <ProfileTabs profile={profile.data} initialTab={initialTab} />
      ) : profile.isError ? (
        <p className="text-muted">{tCommon('errors.generic')}</p>
      ) : (
        <p className="text-muted">{tCommon('loading')}</p>
      )}
    </>
  );
}

function ProfileTabs({ profile, initialTab }: { profile: MyProfile; initialTab: ProfileTab }) {
  const t = useTranslations('profile');
  const tTabs = useTranslations('profile.tabs');
  const tAlbums = useTranslations('albums');
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  // Koncept žije nad záložkami – pri prepnutí na Nastavenia a späť sa nestratí.
  const form = useProfileDraft(profile);

  const selectTab = (next: ProfileTab) => {
    setTab(next);
    // Adresa bez navigácie (odkaz sa dá zdieľať / otvoriť z Okolia), stav ostáva v pamäti.
    const url = new URL(window.location.href);
    if (next === 'upravit') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url);
  };

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = PROFILE_TABS.indexOf(tab);
    const next =
      PROFILE_TABS[
        (index + (event.key === 'ArrowRight' ? 1 : -1) + PROFILE_TABS.length) % PROFILE_TABS.length
      ];
    selectTab(next);
    document.getElementById(`profile-tab-${next}`)?.focus();
  };

  return (
    <>
      <ProfileHeader profile={profile} hasUnsavedChanges={form.isDirty} />
      <ProfileCompletionCard
        profile={profile}
        onEdit={(step) => {
          selectTab('upravit');
          // Až po prekreslení – skrytá záložka sa nedá posunúť.
          requestAnimationFrame(() =>
            document.getElementById(COMPLETION_TARGETS[step])?.scrollIntoView({ block: 'start' }),
          );
        }}
      />
      <div
        role="tablist"
        aria-label={tTabs('label')}
        onKeyDown={onTabKey}
        className="bg-surface mb-5 grid grid-cols-2 gap-1 rounded-2xl p-1">
        {PROFILE_TABS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`profile-tab-${value}`}
            aria-selected={tab === value}
            aria-controls={`profile-panel-${value}`}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => selectTab(value)}
            className={`relative min-h-11 rounded-xl px-2 text-sm font-semibold ${
              tab === value ? 'bg-background text-foreground shadow-sm' : 'text-muted'
            }`}>
            {tTabs(value)}
            {value === 'upravit' && form.isDirty ? (
              <span aria-hidden className="bg-accent absolute top-2 right-2 size-2 rounded-full" />
            ) : null}
          </button>
        ))}
      </div>

      {/* Obe záložky ostávajú v DOM (druhá skrytá), aby sa rozpísaný koncept nestratil. */}
      <div
        role="tabpanel"
        id="profile-panel-upravit"
        aria-labelledby="profile-tab-upravit"
        hidden={tab !== 'upravit'}
        className="pb-24 md:pb-0">
        <div className="flex flex-col gap-8">
          {/* PhotoManager má vlastný nadpis „Fotky“ s počtom. */}
          <div className="flex flex-col gap-3">
            <PhotoManager />
            <Link
              href="/profile/albumy"
              className="bg-surface flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3">
              <Lock aria-hidden className="text-accent size-6 shrink-0" />
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">{tAlbums('title')}</span>
                <span className="text-muted text-xs">{tAlbums('linkHint')}</span>
              </span>
              <ChevronRight aria-hidden className="text-muted size-5 shrink-0" />
            </Link>
          </div>
          <Section id="about-title" title={t('details.title')}>
            <AboutFields draft={form.draft} invalid={form.invalid} onChange={form.set} />
          </Section>
          <Section
            id="prompts-title"
            title={t('promptsSection.title')}
            hint={t('promptsSection.hint')}>
            <PromptsFields
              prompts={form.draft.prompts}
              invalid={form.invalid}
              onChange={form.set}
            />
          </Section>
          <Section id="body-title" title={t('details.bodyTitle')} hint={t('details.bodyHint')}>
            <BodyFields draft={form.draft} invalid={form.invalid} onChange={form.set} />
          </Section>
          <Section id="attributes-title" title={t('attributes.title')}>
            <AttributesFields draft={form.draft} onChange={form.set} />
          </Section>
        </div>
        <SaveBar
          isDirty={form.isDirty}
          status={form.status}
          saving={form.saving}
          onSave={form.save}
          onDiscard={form.discard}
        />
      </div>
      <div
        role="tabpanel"
        id="profile-panel-nastavenia"
        aria-labelledby="profile-tab-nastavenia"
        hidden={tab !== 'nastavenia'}>
        <ProfileSettingsTab
          flags={{
            hide_distance: profile.hide_distance,
            hide_online: profile.hide_online,
            is_incognito: profile.is_incognito,
            email_notifications: profile.email_notifications,
          }}
        />
      </div>
    </>
  );
}
