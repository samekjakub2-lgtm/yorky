'use client';

import { MapPin, MessageCircleMore, Ruler, RulerDimensionLine, Weight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { OnlineDot, Tag } from '@/components/chip';
import { VerifiedBadge } from '@/components/verified-badge';
import { formatDistanceBucket } from '@/features/discovery/distance';
import { useProfile } from '@/features/profile/api';
import { useAttributeLabels } from '@/features/profile/attribute-labels';
import { parseLookingFor, parseOrientation, parseRole } from '@/features/profile/attributes';
import { useRecordProfileView } from '@/features/profile-views/api';
import { REPORT_REASONS, useBlockUser, useReportUser } from '@/features/safety/api';
import { useStatusLabel } from '@/features/status/status-label';

/**
 * Detail profilu nad balíčkom (spodný panel) – zásobník kariet ostáva v pamäti. Dáta iba
 * z RPC get_profile. Otvorenie zapíše návštevu ako detail z Okolia (inkognito = nič).
 */
export function CardDetailSheet({
  userId,
  name,
  onClose,
  onRemoved,
}: {
  userId: string;
  name: string;
  onClose: () => void;
  /** Používateľ profil zablokoval alebo nahlásil – karta má zmiznúť z balíčka. */
  onRemoved: (notice: string | null) => void;
}) {
  const t = useTranslations('discovery');
  const tProfile = useTranslations('discovery.profile');
  const tSafety = useTranslations('safety');
  const tCommon = useTranslations('common');
  const labels = useAttributeLabels();
  const statusLabel = useStatusLabel();
  const profile = useProfile(userId);
  const block = useBlockUser();
  const report = useReportUser();
  const [mode, setMode] = useState<'view' | 'report' | 'block'>('view');
  const [error, setError] = useState(false);
  useRecordProfileView(userId, profile.isSuccess && !!profile.data);

  const person = profile.data;
  const role = parseRole(person?.role);
  const orientation = parseOrientation(person?.orientation);
  const lookingFor = parseLookingFor(person?.looking_for);
  const status = person ? statusLabel(person.status_preset, person.status_text) : null;
  const tags = [
    ...(role ? [labels.role(role)] : []),
    ...(orientation ? [labels.orientation(orientation)] : []),
    ...lookingFor.map((value) => labels.lookingFor(value)),
  ];

  const onBlock = async () => {
    try {
      await block.mutateAsync(userId);
      onRemoved(null);
    } catch {
      setError(true);
    }
  };

  const onReport = async (reason: (typeof REPORT_REASONS)[number]) => {
    try {
      await report.mutateAsync({ reportedId: userId, reason });
      onRemoved(tProfile('reported'));
    } catch {
      setError(true);
    }
  };

  return (
    <BottomSheet open title={name} closeLabel={tCommon('close')} onClose={onClose}>
      {profile.isPending ? (
        <p className="text-muted">{tCommon('loading')}</p>
      ) : !person ? (
        <p className="text-muted">
          {profile.isError ? tCommon('errors.generic') : tProfile('notFound')}
        </p>
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex flex-col gap-1">
            <p className="flex items-center gap-2 text-xl font-extrabold">
              {tCommon('nameAge', { name: person.display_name, age: person.age })}
              {person.is_verified ? <VerifiedBadge label={t('verified')} /> : null}
            </p>
            {person.is_verified ? <p className="text-muted text-xs">{t('verifiedInfo')}</p> : null}
            <p className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {person.is_online ? (
                <span className="text-foreground flex items-center gap-1.5 font-semibold">
                  <OnlineDot className="ring-0" />
                  {labels.online}
                </span>
              ) : null}
              <span className="flex items-center gap-1">
                <MapPin aria-hidden className="size-4" />
                {formatDistanceBucket(t, person.distance_bucket_km)}
              </span>
              {person.height_cm ? (
                <span className="flex items-center gap-1">
                  <Ruler aria-hidden className="size-4" />
                  {tProfile('height', { cm: person.height_cm })}
                </span>
              ) : null}
              {person.weight_kg ? (
                <span className="flex items-center gap-1">
                  <Weight aria-hidden className="size-4" />
                  {tProfile('weight', { kg: person.weight_kg })}
                </span>
              ) : null}
              {person.penis_length_cm ? (
                <span className="flex items-center gap-1">
                  <RulerDimensionLine aria-hidden className="size-4" />
                  {tProfile('penisLength', { cm: person.penis_length_cm })}
                </span>
              ) : null}
            </p>
          </div>
          {status ? (
            <p className="bg-accent-soft text-accent flex items-start gap-2 self-start rounded-2xl px-3 py-2 text-sm font-semibold">
              <MessageCircleMore aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="sr-only">{tProfile('statusLabel')}</span>
              <span className="break-words">{status}</span>
            </p>
          ) : null}
          {tags.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <li key={tag}>
                  <Tag>{tag}</Tag>
                </li>
              ))}
            </ul>
          ) : null}
          {person.bio ? (
            <section className="flex flex-col gap-1">
              <h3 className="text-sm font-bold">{tProfile('about')}</h3>
              <p className="break-words whitespace-pre-wrap">{person.bio}</p>
            </section>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {tCommon('errors.generic')}
            </p>
          ) : null}
          <section className="flex flex-col gap-2 border-t border-black/5 pt-4 dark:border-white/10">
            {mode === 'report' ? (
              <>
                <h3 className="text-sm font-bold">{tProfile('reportTitle')}</h3>
                {REPORT_REASONS.map((reason) => (
                  <Button
                    key={reason}
                    variant="secondary"
                    disabled={report.isPending}
                    onClick={() => void onReport(reason)}>
                    {tSafety(`reasons.${reason}`)}
                  </Button>
                ))}
                <Button variant="secondary" onClick={() => setMode('view')}>
                  {tCommon('cancel')}
                </Button>
              </>
            ) : mode === 'block' ? (
              <>
                <p className="text-sm">{tProfile('blockConfirm', { name: person.display_name })}</p>
                <Button variant="danger" loading={block.isPending} onClick={() => void onBlock()}>
                  {tSafety('block')}
                </Button>
                <Button variant="secondary" onClick={() => setMode('view')}>
                  {tCommon('cancel')}
                </Button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setMode('report')}>
                  {tSafety('report')}
                </Button>
                <Button variant="secondary" onClick={() => setMode('block')}>
                  {tSafety('block')}
                </Button>
              </div>
            )}
          </section>
        </div>
      )}
    </BottomSheet>
  );
}
