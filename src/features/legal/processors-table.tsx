import { getTranslations } from 'next-intl/server';

import { PROCESSORS } from '@/config/legal';

/** Tabuľka sprostredkovateľov v zásadách – generuje sa z `src/config/legal.ts`. */
export async function ProcessorsTable() {
  const t = await getTranslations('legalPrivacy');
  return (
    <div className="mt-4">
      <h3 className="mb-2 font-semibold">{t('processorsTitle')}</h3>
      <dl className="flex flex-col gap-3">
        {PROCESSORS.map((p) => (
          <div key={p.key} className="bg-surface rounded-2xl p-4 text-sm">
            <dt className="font-semibold">{p.name}</dt>
            <dd>
              <span className="text-muted">{t('processorsHead.purpose')}: </span>
              {t(`processors.${p.key}`)}
            </dd>
            <dd>
              <span className="text-muted">{t('processorsHead.location')}: </span>
              {t(`locations.${p.location}`)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
