import { GuideIndexView } from '@/features/guide/guide-index-view';
import { guideIndexMetadata } from '@/features/guide/metadata';

export const generateMetadata = () => guideIndexMetadata('cs');

export default function GuidePage() {
  return <GuideIndexView locale="cs" />;
}
