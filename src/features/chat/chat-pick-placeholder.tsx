import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/empty-state';
import { ChatIllustration } from '@/components/illustrations';

/** Pravý panel chatu na desktope, kým nie je otvorená žiadna konverzácia. */
export async function ChatPickPlaceholder() {
  const t = await getTranslations('chat');
  return (
    <div className="flex h-full flex-col justify-center">
      <EmptyState illustration={<ChatIllustration />} title={t('pickTitle')} body={t('pickBody')} />
    </div>
  );
}
