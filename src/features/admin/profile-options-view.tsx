import { getTranslations } from 'next-intl/server';

import { AddProfileOption, ProfileOptionRow } from '@/features/admin/profile-options-editor';
import { listProfileOptions } from '@/features/admin/queries';
import { AdminHeading, Card } from '@/features/admin/ui';
import { ATTRIBUTE_KINDS, MAX_OPTIONS_PER_ATTRIBUTE } from '@/features/profile/attributes';

/** Tri skupiny volieb „O mne v skratke“ s poradím, skrytím, premenovaním a mazaním. */
export async function ProfileOptionsView() {
  const t = await getTranslations('admin.options');
  const rows = await listProfileOptions();

  return (
    <>
      <AdminHeading title={t('title')} />
      <p className="text-muted -mt-2 mb-4 max-w-2xl text-sm">{t('intro')}</p>
      <div className="flex max-w-3xl flex-col gap-4">
        {ATTRIBUTE_KINDS.map((kind) => {
          const options = rows.filter((row) => row.attribute === kind);
          return (
            <Card key={kind} className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold">{t(`groups.${kind}`)}</h2>
                <span className="text-muted text-sm">
                  {t('groupCount', { count: options.length, max: MAX_OPTIONS_PER_ATTRIBUTE })}
                </span>
              </div>
              {options.length === 0 ? (
                <p className="text-muted text-sm">{t('empty')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {options.map((option, index) => (
                    <ProfileOptionRow
                      key={option.key}
                      option={{
                        attribute: kind,
                        key: option.key,
                        labelSk: option.label_sk,
                        labelCs: option.label_cs,
                        isActive: option.is_active,
                        profileCount: option.profile_count,
                      }}
                      isFirst={index === 0}
                      isLast={index === options.length - 1}
                    />
                  ))}
                </ul>
              )}
              {options.length < MAX_OPTIONS_PER_ATTRIBUTE ? (
                <AddProfileOption attribute={kind} groupName={t(`groups.${kind}`)} />
              ) : null}
            </Card>
          );
        })}
        <p className="text-muted text-xs">{t('hiddenHint')}</p>
      </div>
    </>
  );
}
