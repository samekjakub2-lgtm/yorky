import Link from 'next/link';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';

import { Photo } from '@/components/photo';
import { AlbumReview } from '@/features/admin/album-review';
import { DATE } from '@/features/admin/format';
import { GrantPremiumForm } from '@/features/admin/grant-premium-form';
import { ModerationAction } from '@/features/admin/moderation-action';
import {
  getUser,
  getUserAlbumSummary,
  getUserVerification,
  listUserPhotos,
} from '@/features/admin/queries';
import type { StaffRole } from '@/features/admin/roles';
import { Badge, Card, Field } from '@/features/admin/ui';
import { labelFor } from '@/features/profile/attribute-catalog';
import type { AttributeKind } from '@/features/profile/attributes';
import { getAttributeCatalog } from '@/features/profile/queries';
import { parsePrompts } from '@/features/profile/prompts';
import { parseStatusPreset } from '@/features/status/schemas';

/**
 * Profil, stav, fotky, súkromné albumy a akcie jedného používateľa – v detaile nahlásenia
 * aj v správe používateľov. Fotky cez podpísané URL na 60 s; zobrazenie sa zapisuje do
 * auditu (DB). Albumy až po zadaní dôvodu (AlbumReview).
 */
export async function UserPanel({
  userId,
  reportId,
  role,
}: {
  userId: string;
  reportId?: string;
  role: StaffRole;
}) {
  const t = await getTranslations('admin');
  const locale = await getLocale();
  const tStatus = await getTranslations('status.presets');
  const tPrompts = await getTranslations('prompts.questions');
  const format = await getFormatter();
  const [user, photos, verification, catalog, albumSummary] = await Promise.all([
    getUser(userId),
    listUserPhotos(userId),
    getUserVerification(userId),
    getAttributeCatalog(),
    getUserAlbumSummary(userId, reportId),
  ]);
  const isAdmin = role === 'admin';
  const date = (value: string) => format.dateTime(new Date(value), DATE);
  const none = t('user.none');
  const statusPreset = parseStatusPreset(user.status_preset);
  const status = statusPreset ? tStatus(statusPreset) : user.status_text;
  const prompts = parsePrompts(user.prompts);
  // Skrytú (alebo zmazanú) voľbu admin vidí aspoň ako kľúč.
  const attr = (kind: AttributeKind, key: string) => labelFor(catalog, kind, key, locale) ?? key;
  const roleLabel = user.role ? attr('role', user.role) : null;
  const orientationLabel = user.orientation ? attr('orientation', user.orientation) : null;
  const lookingForLabels = (user.looking_for ?? []).map((key) => attr('looking_for', key));

  const premium =
    user.premium_source === 'manual' && user.premium_until
      ? t('user.premiumManual', { date: date(user.premium_until) })
      : user.premium_source === 'stripe'
        ? user.premium_until
          ? t('user.premiumStripe', { date: date(user.premium_until) })
          : t('user.premiumStripeOpen')
        : t('user.premiumNone');

  const privacy = [
    user.is_incognito ? t('user.incognito') : null,
    user.hide_online ? t('user.hideOnline') : null,
    user.hide_distance ? t('user.hideDistance') : null,
  ].filter((v): v is string => v !== null);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <h2 className="mb-3 flex flex-wrap items-center gap-2 text-lg font-bold">
          {user.display_name ?? t('user.noProfile')}
          {user.is_banned ? (
            <Badge tone="danger">{t('user.banned')}</Badge>
          ) : (
            <Badge>{t('user.active')}</Badge>
          )}
          {user.premium_source ? <Badge tone="accent">{t('user.premium')}</Badge> : null}
          {verification?.is_verified ? (
            <Badge tone="accent">{t('verifications.verifiedBadge')}</Badge>
          ) : null}
        </h2>
        <dl className="flex flex-col gap-2">
          <Field label={t('user.id')}>
            <code className="text-sm break-all">{user.id}</code>
          </Field>
          <Field label={t('user.email')}>{user.email ?? user.email_masked ?? none}</Field>
          <Field label={t('user.registered')}>{date(user.registered_at)}</Field>
          <Field label={t('user.age')}>{user.age ?? none}</Field>
          <Field label={t('user.bio')}>
            <span className="whitespace-pre-line">{user.bio ?? none}</span>
          </Field>
          <Field label={t('user.prompts')}>
            {prompts.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {prompts.map((item) => (
                  <li key={item.prompt_key}>
                    <span className="text-muted">{tPrompts(item.prompt_key)}</span>{' '}
                    <span className="whitespace-pre-line">{item.answer}</span>
                  </li>
                ))}
              </ul>
            ) : (
              none
            )}
          </Field>
          <Field label={t('user.height')}>
            {user.height_cm ? t('user.cm', { value: user.height_cm }) : none}
          </Field>
          <Field label={t('user.weight')}>
            {user.weight_kg ? t('user.kg', { value: user.weight_kg }) : none}
          </Field>
          <Field label={t('user.length')}>
            {user.penis_length_cm ? t('user.cm', { value: user.penis_length_cm }) : none}
          </Field>
          <Field label={t('user.role')}>{roleLabel ?? none}</Field>
          <Field label={t('user.orientation')}>{orientationLabel ?? none}</Field>
          <Field label={t('user.lookingFor')}>{lookingForLabels.join(', ') || none}</Field>
          <Field label={t('user.locale')}>{user.locale ?? none}</Field>
          <Field label={t('user.privacy')}>{privacy.join(', ') || none}</Field>
          <Field label={t('user.premium')}>{premium}</Field>
          <Field label={t('user.status')}>
            {status && user.status_expires_at
              ? t('user.statusUntil', { status, date: date(user.status_expires_at) })
              : none}
          </Field>
          <Field label={t('verifications.field')}>
            {verification?.is_verified && verification.verified_at
              ? t('verifications.verifiedSince', { date: date(verification.verified_at) })
              : verification?.pending_request_id
                ? t('verifications.pendingLink')
                : t('verifications.notVerified')}
            {verification?.pending_request_id ? (
              <>
                {' '}
                <Link
                  href={`/admin/verifications/${verification.pending_request_id}`}
                  className="underline">
                  {t('verifications.open')}
                </Link>
              </>
            ) : null}
          </Field>
          <Field label={t('user.reports')}>
            {t('user.reportsSummary', {
              total: Number(user.reports_received),
              open: Number(user.reports_open),
            })}
          </Field>
          {user.is_banned ? (
            <>
              <Field label={t('user.state')}>
                {user.banned_at
                  ? t('user.bannedAt', { date: date(user.banned_at) })
                  : t('user.banned')}
              </Field>
              <Field label={t('user.banReason')}>{user.ban_reason ?? none}</Field>
            </>
          ) : null}
        </dl>
      </Card>

      <div className="flex flex-col gap-4">
        <Card>
          <h2 className="mb-1 text-lg font-bold">{t('user.photos')}</h2>
          <p className="text-muted mb-3 text-sm">{t('user.photosHint')}</p>
          {photos.length === 0 ? (
            <p className="text-muted">{t('user.noPhotos')}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo) => (
                <li key={photo.id} className="flex flex-col gap-2">
                  <div className="bg-background aspect-[3/4] overflow-hidden rounded-xl">
                    {photo.url ? (
                      <Photo
                        src={photo.url}
                        alt={t('user.photoAlt', { position: photo.position + 1 })}
                      />
                    ) : (
                      <p className="text-muted p-2 text-xs">{t('user.photoExpired')}</p>
                    )}
                  </div>
                  <ModerationAction
                    kind="deletePhoto"
                    target={{ photoId: photo.id, reportId }}
                    compact
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <AlbumReview
          userId={userId}
          reportId={reportId}
          role={role}
          albumCount={albumSummary.album_count}
          photoCount={albumSummary.photo_count}
          reportedAlbum={albumSummary.reported_album}
        />

        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{t('actions.title')}</h2>
          {status ? <ModerationAction kind="clearStatus" target={{ userId, reportId }} /> : null}
          {verification?.is_verified ? (
            <ModerationAction kind="revokeVerification" target={{ userId }} />
          ) : null}
          {!user.is_banned ? <ModerationAction kind="ban" target={{ userId, reportId }} /> : null}
          {isAdmin ? (
            <>
              <ModerationAction
                kind="wipe"
                target={{ userId, reportId }}
                afterSuccess={reportId ? '/admin/reports' : '/admin/users'}
              />
              {user.is_banned ? <ModerationAction kind="unban" target={{ userId }} /> : null}
              <GrantPremiumForm userId={userId} />
              {user.premium_source === 'manual' ? (
                <ModerationAction kind="revokePremium" target={{ userId }} />
              ) : null}
            </>
          ) : (
            <p className="text-muted text-sm">{t('actions.adminOnly')}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
