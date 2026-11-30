'use client';

import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { searchUsers, type UserSearchRow } from '@/features/admin/actions';
import { DATE } from '@/features/admin/format';
import { Badge } from '@/features/admin/ui';

/** Hľadanie cez Server Action (POST) – hľadaný text nie je v URL ani v logoch požiadaviek. */
export function UserSearch() {
  const t = useTranslations('admin');
  const format = useFormatter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchRow[] | null>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await searchUsers(query);
      if (!result.ok) {
        setResults(null);
        setError(t(`actions.errors.${result.error}`));
        return;
      }
      setResults(result.data);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 md:flex-row md:items-end">
        <div className="flex-1">
          <TextField
            label={t('users.searchLabel')}
            placeholder={t('users.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            minLength={2}
            maxLength={254}
            autoComplete="off"
            spellCheck={false}
            required
            error={error}
          />
        </div>
        <Button type="submit" loading={pending} className="md:w-40">
          {t('users.search')}
        </Button>
      </form>
      <p className="text-muted text-sm">{t('users.hint')}</p>

      {results ? (
        results.length === 0 ? (
          <p className="text-muted">{t('users.noResults')}</p>
        ) : (
          <>
            <p className="text-muted text-sm">{t('users.results', { count: results.length })}</p>
            <ul className="flex flex-col gap-2">
              {results.map((u) => (
                <li key={u.id}>
                  <Link
                    href={`/admin/users/${u.id}`}
                    className="bg-surface flex min-h-14 flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {u.displayName
                        ? t('reports.nameAge', { name: u.displayName, age: u.age ?? '' })
                        : t('reports.noName')}
                      {u.isBanned ? <Badge tone="danger">{t('users.banned')}</Badge> : null}
                      {u.isPremium ? <Badge tone="accent">{t('users.premium')}</Badge> : null}
                    </span>
                    <span className="text-muted text-sm">
                      {u.emailMasked}
                      {' · '}
                      {format.dateTime(new Date(u.createdAt), DATE)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )
      ) : null}
    </div>
  );
}
