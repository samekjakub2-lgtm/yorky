'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Avatar } from '@/components/avatar';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { PageHeader } from '@/components/page-header';
import { useBlockedUsers, useUnblockUser } from '@/features/safety/api';

/** Profil → Nastavenia → Zablokovaní ľudia: zoznam mojich blokov a odblokovanie. */
export function BlockedUsersView() {
  const t = useTranslations('safety.blocked');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const blocked = useBlockedUsers();
  const unblock = useUnblockUser();
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);

  const close = () => {
    setSelected(null);
    unblock.reset();
  };

  return (
    <div className="mb-8 flex flex-col gap-4">
      <PageHeader title={t('title')}>
        <Link
          href="/profile?tab=nastavenia"
          aria-label={t('back')}
          className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-full">
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
      </PageHeader>
      <p className="text-muted text-sm">{t('intro')}</p>

      {blocked.isPending ? (
        <p className="text-muted">{tCommon('loading')}</p>
      ) : blocked.isError ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-muted">{tCommon('errors.generic')}</p>
          <button
            type="button"
            onClick={() => void blocked.refetch()}
            className="bg-surface min-h-11 rounded-xl px-4 text-sm font-semibold">
            {tCommon('retry')}
          </button>
        </div>
      ) : blocked.data.length === 0 ? (
        <p className="bg-surface rounded-2xl p-4">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {blocked.data.map((person) => (
            <li
              key={person.user_id}
              className="bg-surface flex min-h-16 items-center gap-3 rounded-2xl px-4 py-2">
              <Avatar name={person.display_name} seed={person.user_id} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{person.display_name}</span>
                <span className="text-muted text-xs">
                  {t('since', {
                    date: format.dateTime(new Date(person.blocked_at), { dateStyle: 'medium' }),
                  })}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setSelected({ id: person.user_id, name: person.display_name })}
                aria-label={t('unblockLabel', { name: person.display_name })}
                className="bg-background min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold">
                {t('unblock')}
              </button>
            </li>
          ))}
        </ul>
      )}

      <BottomSheet
        open={selected !== null}
        title={selected ? t('confirmTitle', { name: selected.name }) : ''}
        closeLabel={tCommon('close')}
        onClose={close}>
        {selected ? (
          <div className="flex flex-col gap-2 pb-2">
            <p className="mb-2 text-sm">{t('confirm')}</p>
            <Button
              loading={unblock.isPending}
              onClick={() => unblock.mutate(selected.id, { onSuccess: close })}>
              {t('unblock')}
            </Button>
            <Button variant="secondary" onClick={close}>
              {tCommon('cancel')}
            </Button>
            {unblock.isError ? (
              <p role="alert" className="text-sm font-semibold text-red-600">
                {t('failed')}
              </p>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
